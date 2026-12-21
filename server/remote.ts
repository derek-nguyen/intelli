import { timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type pg from 'pg';
import { z } from 'zod';
import { codes, grant, id, permission, Problem, type Principal } from './contracts.ts';
import { database } from './db.ts';
import { mcpBody } from './main.ts';
import { mcp } from './mcp.ts';

const credential = z.strictObject({
  id,
  token: z.string().regex(/^[a-f0-9]{64}$/),
  expiresAt: z.iso.datetime(),
});
const binding = z
  .strictObject({
    enabled: z.literal(true),
    audience: z.literal('intelli-mcp'),
    owner: z.literal('studio'),
    clients: z.array(credential).min(1),
  })
  .refine(
    ({ clients }) =>
      new Set(clients.map((c) => c.id)).size === clients.length &&
      new Set(clients.map((c) => c.token)).size === clients.length
  );

// Grant configuration can disappear independently of authentication.
const delegation = z.strictObject({
  clientId: id.refine((value) => value.startsWith('composio-') && value.length > 9),
  proposal: permission.optional(),
  report: grant.optional(),
});

function fromFile(path: string | undefined): unknown {
  if (!path) return undefined;
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function remote(
  reader: pg.Pool,
  writer: pg.Pool | null,
  load = () => fromFile(process.env.INTELLI_REMOTE_FILE),
  grants = () => fromFile(process.env.INTELLI_GRANTS_FILE)
) {
  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    const current = (): Principal => {
      let config;
      try {
        config = binding.parse(load());
      } catch {
        throw new Problem('unauthorized');
      }
      const key = Buffer.from(req.headers.authorization ?? '');
      const client = config.clients.find((c) => {
        const expected = Buffer.from('Bearer ' + c.token);
        return key.length === expected.length && timingSafeEqual(key, expected);
      });
      if (!client || Date.parse(client.expiresAt) <= Date.now()) throw new Problem('unauthorized');
      if (writer) {
        try {
          const { clientId, proposal, report } = delegation.parse(grants());
          if (clientId === client.id) return { owner: config.owner, client: { ...client, proposal, report } };
        } catch {
          // Missing, disabled or invalid grants allow only the six reads.
        }
      }
      return { owner: config.owner, client };
    };
    try {
      current();
      if (req.url !== '/mcp' || req.method !== 'POST' || req.headers.origin !== undefined)
        throw new Problem('forbidden');
      await mcp(reader, current, req, res, await mcpBody(req), writer);
    } catch (error) {
      if (res.headersSent) return void res.end();
      const code = error instanceof Problem ? error.code : 'unavailable';
      res.writeHead(codes[code], { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ code }));
    }
  });
}

// Reject a swapped or elevated role before accepting remote traffic.
export async function verifyRole(pool: pg.Pool, append: boolean) {
  const check = await pool.query(
    `
    SELECT bool_and(has_table_privilege(name,'SELECT')
      AND has_table_privilege(name,'INSERT') = $1
      AND NOT has_table_privilege(name,'UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')) AS valid
    FROM (VALUES ('intelli_records'), ('intelli_events')) AS tables(name)`,
    [append]
  );
  if (!check.rows[0]?.valid) throw Error('Unexpected remote database privileges.');
}

if (import.meta.main) {
  const reader = database();
  await verifyRole(reader, false);
  let writer = process.env.INTELLI_ACTION_DATABASE_URL
    ? database(process.env.INTELLI_ACTION_DATABASE_URL)
    : null;
  if (writer) {
    try {
      await verifyRole(writer, true);
    } catch {
      console.error('Action database unavailable or misconfigured. Serving reads only.');
      await writer.end();
      writer = null;
    }
  }
  const server = remote(reader, writer);
  server.listen(4311, process.env.INTELLI_REMOTE_BIND === 'bridge' ? '0.0.0.0' : '127.0.0.1');
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, () =>
      server.close(() => {
        void reader.end();
        void writer?.end();
      })
    );
}
