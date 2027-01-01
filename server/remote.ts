import { privateApi } from './private-api.ts';
import { isDeepStrictEqual } from 'node:util';
import { timingSafeEqual } from 'node:crypto';
import { binding, delegation, fromFile } from './remote-access.ts';
import { createServer } from 'node:http';
import type pg from 'pg';
import { codes, Problem, type Principal } from './contracts.ts';
import { database } from './db.ts';
import { mcp, mcpBody } from './mcp.ts';

export function remote(
  reader: pg.Pool,
  writer: pg.Pool | null,
  load = () => fromFile(process.env.INTELLI_REMOTE_FILE),
  grants = () => fromFile(process.env.INTELLI_GRANTS_FILE),
  transition = false,
  personal?: { reader:pg.Pool; writer:pg.Pool|null }
) {
  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    const authenticate = (): Principal => {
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
      try {
        const { clientId, proposal, report, knowledge, personal:direct } = delegation.parse(grants());
        if (clientId === client.id)
          return {
            owner: config.owner,
            client: {
              ...client,
              knowledge: direct && (!personal || knowledge!=='personal') ? undefined : knowledge,
              ...(direct && personal && knowledge==='personal' ? {personal:true as const} : {}),
              ...(writer ? { proposal, report } : {}),
            },
          };
      } catch {
        // Missing, disabled or invalid grants allow only the six reads.
      }
      return { owner: config.owner, client };
    };
    try {
      const first = authenticate();
      const current = () => {
        const now = authenticate();
        if (!isDeepStrictEqual(first, now)) throw new Problem('forbidden');
        return now;
      };
      const notes = first.client.personal ? personal! : {reader,writer};
      if (req.headers.origin !== undefined) throw new Problem('forbidden');
      if (transition && req.url === '/mcp' && req.method === 'POST') {
        await mcp(reader, current, req, res, await mcpBody(req), writer, true, notes);
        return;
      }
      const result = await privateApi(req, reader, writer, current, notes);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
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
  const excess = await pool.query(
    `SELECT 1 FROM pg_tables
    WHERE schemaname='public' AND (left(tablename,3)='kb_' OR tablename='intelli_request_keys')
      AND (has_table_privilege(tablename,'UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
        OR (has_table_privilege(tablename,'INSERT') AND NOT ($1 AND tablename='kb_requests')))`,
    [append]
  );
  if (excess.rowCount) throw Error('Unexpected remote knowledge privileges.');
}

// Dedicated roles cannot read workspace data or act as a reviewer or publisher.
export async function verifyPersonalRole(pool:pg.Pool, append:boolean) {
  const tables = ['kb_collections','kb_current','kb_revisions','kb_vectors','kb_grants','kb_requests','kb_journal'];
  const result = await pool.query(
    `SELECT current_database() AS db,
        bool_and(has_table_privilege(tablename,'SELECT')=(tablename=ANY($1))
        AND has_table_privilege(tablename,'INSERT')=($2 AND tablename='kb_requests')
        AND NOT has_table_privilege(tablename,'UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')) AS valid,
        count(*) FILTER (WHERE tablename=ANY($1))::int AS matched
     FROM pg_tables WHERE schemaname='public'`,[tables,append]);
  const {db,valid,matched} = result.rows[0];
  if (db!=='intelli_personal' || !valid || matched!==tables.length)
    throw Error('Unexpected personal database or privileges.');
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
  let personal: {reader:pg.Pool;writer:pg.Pool|null}|undefined;
  if (process.env.INTELLI_PERSONAL_DATABASE_URL) {
    const read = database(process.env.INTELLI_PERSONAL_DATABASE_URL);
    await verifyPersonalRole(read,false);
    const append = process.env.INTELLI_PERSONAL_ACTION_DATABASE_URL
      ? database(process.env.INTELLI_PERSONAL_ACTION_DATABASE_URL) : null;
    if (append) await verifyPersonalRole(append,true);
    personal = {reader:read,writer:append};
  }
  const server = remote(reader, writer, undefined, undefined, process.argv.includes('--transition'), personal);
  server.listen(4311, process.env.INTELLI_REMOTE_BIND === 'bridge' ? '0.0.0.0' : '127.0.0.1');
  for (const signal of ['SIGINT', 'SIGTERM', 'disconnect'])
    process.once(signal, () =>
      server.close(() => {
        void reader.end();
        void writer?.end();
        void personal?.reader.end();
        void personal?.writer?.end();
      })
    );
}
