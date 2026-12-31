import pg from 'pg';
import { migrate } from '../../server/db.ts';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import assert from 'node:assert/strict';
import { git, head, refresh } from '../../server/vault.ts';
import { sample } from './sample.ts';

export const socket = process.argv[2];
assert(
  /^\/tmp\/intelli-pg-lab\.[a-zA-Z0-9]{8}\/socket$/.test(socket) &&
    statSync(socket + '/.s.PGSQL.5432').isSocket(),
);
export function connect(database: 'postgres' | 'writes' = 'postgres') {
  return new pg.Pool({
    host: socket,
    port: 5432,
    database,
    user: 'root',
    max: 4,
    connectionTimeoutMillis: 3000,
    statement_timeout: 10000,
  });
}
export async function seed(db: pg.Pool) {
  const {
    rows: [state],
  } = await db.query(
    "SELECT current_user,inet_server_addr() as host,current_setting('listen_addresses') as address,current_setting('data_directory') as dir",
  );
  assert.deepEqual(state, { current_user: 'root', host: null, address: '', dir: '/tmp/fixture' });
  await migrate(db);
  // Real grant table is empty, throughout. This ephemeral test schema supplies
  // read-only fixture relations solely to isolated test connections.
  await db.query(`CREATE SCHEMA scenario;
 CREATE TABLE scenario.inputs (mode text NOT NULL);
 INSERT INTO scenario.inputs VALUES ('full');
 CREATE VIEW scenario.kb_grants AS
 SELECT 'studio'::text AS owner,'lab'::text AS collection,'composio-lab'::text AS client,
 op AS capability,md5('fixture-'||op||case when mode='replaced' then '2' else '1' end)::uuid grant_id,
 CASE WHEN mode='expired' THEN '-infinity' ELSE 'infinity' END::timestamptz expires_at
 FROM scenario.inputs CROSS JOIN (VALUES ('read'),('capture'),('revise')) as kinds(op)
 WHERE mode<>'off' AND (mode<>'read' OR op='read') AND (mode<>'capture' OR op<>'revise')`);
  assert.equal((await db.query('SELECT * FROM public.kb_grants')).rowCount, 0);
  console.log(
    'PASS PostgreSQL peer via private socket, no TCP, actual migrations, zero stored authorizations',
  );
}
export function scenario(database: 'postgres' | 'writes' = 'postgres') {
  return new pg.Pool({
    host: socket,
    port: 5432,
    user: 'root',
    database,
    max: 4,
    connectionTimeoutMillis: 3000,
    statement_timeout: 10000,
    options: '-c search_path=scenario,public',
  });
}
export function vault(restricted = false) {
  const repo = mkdtempSync('/tmp/intelli-kb-fixture-');
  const config = { owner: 'studio', collection: restricted ? 'outside' : 'lab', repo };
  git(repo, 'init', '--quiet', '-b', 'main');
  function put(path: string, markdown: string) {
    const output = join(repo, path);
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, markdown);
  }
  for (const [key, path, , day, title, heading, text] of sample) {
    if ((key === 'other') !== restricted) continue;
    put(
      path,
      '---\ntitle: ' +
        title +
        '\ndate: ' +
        day +
        '\n---\n## ' +
        heading +
        '\n\n' +
        text +
        '\n\n[project:studio]\n',
    );
  }
  const commit = () => {
    git(repo, 'add', '--all');
    git(repo, 'commit', '-qm', 'test: synthetic input');
    return head(config);
  };
  const initial = commit();
  assert.equal(git(repo, 'remote'), '');
  return {
    config,
    initial,
    put,
    commit,
    refresh: async (db: pg.Pool) => refresh(db, config),
    close: () => rmSync(repo, { recursive: true, force: true }),
  };
}
