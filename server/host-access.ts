import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import type pg from 'pg';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { Problem, parse, type Principal } from './contracts.ts';
import { transaction } from './db.ts';

const random = () => randomBytes(32).toString('hex');
const hash = (text: string) => createHash('sha256').update(text).digest('hex');
const derive = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );
const credentials = z.strictObject({
  username: z.string().trim().min(1).max(80),
  password: z.string().min(12).max(256),
});
const issue = z.strictObject({
  name: z.string().trim().min(1).max(64),
  writable: z.boolean(),
  days: z.union([z.literal(7), z.literal(30), z.literal(90), z.literal(365)]),
});

export async function initializeAccess(pool: pg.Pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS host_admin (
      singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
      username text NOT NULL, salt text NOT NULL, password_hash bytea NOT NULL
    );
    CREATE TABLE IF NOT EXISTS host_sessions (
      hash text PRIMARY KEY, expires_at timestamptz NOT NULL
    );
    GRANT SELECT ON intelli_records,intelli_events TO studio_reader;
  `);
}

export function accessManager(studio: pg.Pool, grants: pg.Pool, secure: boolean) {
  const cookie = secure ? '__Host-intelli' : 'intelli_session';
  const options = '; HttpOnly; SameSite=Strict; Path=/' + (secure ? '; Secure' : '');
  const session = (req: IncomingMessage) =>
    hash(
      req.headers.cookie
        ?.split(/;\s*/)
        .find((c) => c.startsWith(cookie + '='))
        ?.slice(cookie.length + 1) ?? '',
    );
  async function createSession(
    res: ServerResponse,
    setup?: { username: string; salt: string; digest: Buffer },
  ) {
    const token = random();
    await transaction(studio, async (db) => {
      if (
        setup &&
        !(
          await db.query(
            'INSERT INTO host_admin(username,salt,password_hash) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
            [setup.username, setup.salt, setup.digest],
          )
        ).rowCount
      )
        throw new Problem('version_conflict');
      await db.query('DELETE FROM host_sessions WHERE expires_at<=now()');
      await db.query("INSERT INTO host_sessions VALUES ($1, now()+interval '7 days')", [hash(token)]);
    });

    res.setHeader('Set-Cookie', cookie + '=' + token + options + '; Max-Age=604800');
  }
  // Bound memory use during password derivation and throttle failed attempts on this single-owner instance.
  let deriving = false;
  let failures = 0;
  let retryAt = 0;
  return {
    async state(req: IncomingMessage) {
      const {
        rows: [row],
      } = await studio.query(
        `SELECT EXISTS(SELECT FROM host_admin) AS initialized,
        EXISTS(SELECT FROM host_sessions WHERE hash=$1 AND expires_at>now()) AS signed_in`,
        [session(req)],
      );
      return row.signed_in ? 'active' : row.initialized ? 'login' : 'setup';
    },
    async login(res: ServerResponse, value: unknown, setup: boolean) {
      const { username, password } = parse(credentials, value);
      if (deriving || Date.now() < retryAt) return false;
      deriving = true;
      try {
        const {
          rows: [admin],
        } = await studio.query('SELECT * FROM host_admin');
        if (setup && admin) throw new Problem('version_conflict');
        if (!setup && !admin) throw new Problem('forbidden');
        const salt = admin?.salt ?? random();
        const digest = await derive(password, salt);
        if (!setup && (!timingSafeEqual(admin.password_hash, digest) || username !== admin.username)) {
          if (++failures >= 5) retryAt = Date.now() + Math.min(60000, 1000 * 2 ** (failures - 5));
          throw new Problem('unauthorized');
        }
        await createSession(res, setup ? { username, salt, digest } : undefined);
        failures = 0;
        return true;
      } finally {
        deriving = false;
      }
    },
    async signInOwner(res: ServerResponse) {
      if (!(await studio.query('SELECT 1 FROM host_admin')).rowCount) throw new Problem('forbidden');
      await createSession(res);
    },
    async logout(req: IncomingMessage, res: ServerResponse) {
      await studio.query('DELETE FROM host_sessions WHERE hash=$1', [session(req)]);
      res.setHeader('Set-Cookie', cookie + '=' + options + '; Max-Age=0');
    },
    async list() {
      return (
        await grants.query('SELECT id,name,writable,expires_at FROM agent_tokens ORDER BY expires_at DESC')
      ).rows;
    },
    async issue(input: unknown) {
      const { name, writable, days } = parse(issue, input);
      const token = 'intelli_' + random(),
        id = 'agent-' + randomUUID();
      await transaction(grants, async (db) => {
        await db.query('INSERT INTO agent_tokens VALUES ($1,$2,$3,$4,now()+make_interval(days => $5))', [
          id,
          name,
          hash(token),
          writable,
          days,
        ]);
        await db.query(
          `INSERT INTO kb_grants(owner,collection,client,capability,expires_at)
          SELECT 'personal','personal',id,capability,expires_at FROM agent_tokens,unnest($2::text[]) capability WHERE id=$1`,
          [id, writable ? ['read', 'capture', 'revise'] : ['read']],
        );
      });
      return { id, token };
    },
    async revoke(value: unknown) {
      const { id } = parse(z.strictObject({ id: z.string().regex(/^agent-[a-f0-9-]{36}$/) }), value);
      await transaction(grants, async (db) => {
        // Serialize revocation with attachment publication by this token.
        await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 41))', [id]);
        if (!(await db.query('DELETE FROM agent_tokens WHERE id=$1', [id])).rowCount)
          throw new Problem('not_found');
        await db.query(
          "DELETE FROM kb_grants WHERE owner='personal' AND collection='personal' AND client=$1",
          [id],
        );
      });
    },
    async agent(req: IncomingMessage): Promise<Principal> {
      const token = req.headers.authorization?.match(/^Bearer (intelli_[a-f0-9]{64})$/i)?.[1];
      if (!token) throw new Problem('unauthorized');
      const {
        rows: [agent],
      } = await grants.query('SELECT id FROM agent_tokens WHERE hash=$1 AND expires_at>now()', [hash(token)]);
      if (!agent) throw new Problem('unauthorized');
      return { owner: 'studio', client: { id: agent.id, token, knowledge: 'personal', personal: true } };
    },
  };
}
