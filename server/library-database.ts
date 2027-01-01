import { lstatSync, unlinkSync } from 'node:fs';
import type pg from 'pg';
import { z } from 'zod';
import { database, transaction } from './db.ts';
import { buildIndex, libraryApi, type ReaderNote } from './library-api.ts';
import { checkPath } from './personal-library.ts';

const uuid=z.uuid();

// Reader processes may only see the two current-state views in intelli_personal.
export async function verifyWebRole(pool:pg.Pool) {
  const {rows:[role]}=await pool.query(`
    SELECT current_database()='intelli_personal' AND current_user='intelli_personal_web'
      AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls OR rolreplication)
      AND NOT EXISTS (SELECT FROM pg_auth_members WHERE member=pg_roles.oid)
      AND NOT EXISTS (SELECT FROM pg_class c WHERE c.relnamespace='public'::regnamespace
          AND c.relkind IN ('r','v','p','m') AND has_table_privilege(c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'))
      AND (SELECT bool_and(has_table_privilege(name,'SELECT')
          AND NOT has_table_privilege(name,'INSERT,UPDATE,DELETE,TRUNCATE'))
        FROM (VALUES ('personal_web.collection'),('personal_web.notes')) AS views(name)) AS valid
    FROM pg_roles WHERE rolname=current_user`);
  if (!role?.valid) throw Error('Unexpected web database permissions');
}

export function databaseReader(pool:pg.Pool) {
  let cache:ReturnType<typeof buildIndex>|undefined;
  return async ()=>{
    const index=await transaction(pool,async db=>{
      await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
      const {rows}=await db.query('SELECT revision FROM personal_web.collection');
      const revision:unknown=rows[0]?.revision;
      if (rows.length!==1 || typeof revision!=='string' || !/^[a-f0-9]{40}$/.test(revision)) throw Error('No active personal collection');
      if (cache && cache.revision===revision) return cache;
      const notes=await db.query<Omit<ReaderNote,'updated'>&{recorded:Date}>(
        'SELECT * FROM personal_web.notes ORDER BY path');
      if (!notes.rowCount) throw Error('Empty personal collection');
      const keys=new Set<string>();
      const paths=new Set<string>();
      return buildIndex(revision,notes.rows.map(({recorded,...n})=>{
        checkPath(n.path);
        if (paths.has(n.path) || keys.has(n.key) || !/^[a-f0-9]{24}$/.test(n.key)
            || !/^[a-f0-9]{64}$/.test(n.id) || !uuid.safeParse(n.noteId).success) throw Error('Invalid personal note');
        keys.add(n.key);
        paths.add(n.path);
        return {...n,updated:recorded.toISOString()};
      }));
    });
    cache=index;
    return index;
  };
}

if (import.meta.main) {
  const socket=process.argv[2];
  if (!socket?.startsWith('/') || !process.env.INTELLI_WEB_DATABASE_URL)
    throw Error('Missing private socket or web role');
  process.umask(0o007);
  const pool=database(process.env.INTELLI_WEB_DATABASE_URL);
  await verifyWebRole(pool);
  const stale=lstatSync(socket,{throwIfNoEntry:false});
  if (stale && !stale.isSocket()) throw Error('Unexpected socket path');
  if (stale) unlinkSync(socket);
  const reader=libraryApi(databaseReader(pool));
  reader.listen(socket);
  for (const signal of ['SIGINT','SIGTERM','disconnect'])
    process.once(signal,()=>reader.close(()=>void pool.end()));
}
