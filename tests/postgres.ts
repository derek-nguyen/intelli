import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import pg from 'pg';
import assert from 'node:assert/strict';
import { migrate, records, seed, transaction } from '../server/db.ts';

// Exercise authenticated backup/restore in memory. No unencrypted dump is written to disk.
export function encryptedCopy(input: Buffer) {
  const key = randomBytes(32),
    iv = randomBytes(12);
  const encrypt = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([encrypt.update(input), encrypt.final()]);
  const decrypt = createDecipheriv('aes-256-gcm', key, iv);
  decrypt.setAuthTag(encrypt.getAuthTag());
  return Buffer.concat([decrypt.update(ciphertext), decrypt.final()]);
}

export async function isolated(
  work: (pool: pg.Pool, connectAs: (user: string, password: string) => pg.Pool, container: string) => Promise<void>,
  restore?: (original: pg.Pool, copy: pg.Pool) => Promise<void>
) {
  const password = randomBytes(24).toString('hex');
  function docker(...args: string[]) {
    return execFileSync('docker', args, {
      encoding: 'utf8',
      env: { ...process.env, POSTGRES_PASSWORD: password },
    }).trim();
  }
  const network = docker('network', 'create', 'intelli-api-' + randomBytes(8).toString('hex'));
  let id = '';
  try {
    id = docker(
      'run',
      '-d',
      '--network',
      network,
      '--rm',
      '-e',
      'POSTGRES_PASSWORD',
      '-p',
      '127.0.0.1::5432',
      'postgres:17'
    );
    const port = Number(docker('port', id, '5432/tcp').split(':').pop());
    const connect = (database = 'postgres') =>
      new pg.Pool({ host: '127.0.0.1', port, user: 'postgres', password, database });
    const pool = connect();
    try {
      for (let i = 0; ; i++) {
        try {
          await pool.query('SELECT 1');
          break;
        } catch (error) {
          if (i === 60) throw error;
          await new Promise((r) => setTimeout(r, 300));
        }
      }
      await pool.query('CREATE DATABASE fresh');
      const fresh = connect('fresh');
      try {
        await migrate(fresh);
        assert.equal((await fresh.query('SELECT * FROM kb_grants')).rowCount, 0);
      } finally {
        await fresh.end();
      }
      await migrate(pool, 1);
      await seed(pool, 'studio');
      const original = await transaction(pool, (db) => records(db, 'studio'));
      await migrate(pool);
      await migrate(pool);
      assert.deepEqual(await transaction(pool, (db) => records(db, 'studio')), original);
      assert.equal((await pool.query('SELECT * FROM intelli_migrations')).rowCount, 2);

      await assert.rejects(seed(pool, 'studio'));
      await work(
        pool,
        (user, password) => new pg.Pool({ host: '127.0.0.1', port, user, password, database: 'postgres' }),
        id
      );
      const before = await transaction(pool, (db) => records(db, 'studio'));
      await pool.query('CREATE DATABASE recovered');
      const dump = execFileSync('docker', ['exec', id, 'pg_dump', '-U', 'postgres', '-Fc', 'postgres'], {
        maxBuffer: 32 * 1024 * 1024,
      });
      execFileSync('docker', ['exec', '-i', id, 'pg_restore', '-U', 'postgres', '-e', '-d', 'recovered'], {
        input: encryptedCopy(dump),
      });
      const copy = connect('recovered');
      try {
        await migrate(copy);
        assert.deepEqual(await transaction(copy, (db) => records(db, 'studio')), before);
        const sql = 'SELECT * FROM intelli_events ORDER BY seq';
        assert.deepEqual((await copy.query(sql)).rows, (await pool.query(sql)).rows);
        for (const table of [
          'kb_revisions',
          'kb_current',
          'kb_grants',
          'kb_requests',
          'kb_journal',
          'intelli_request_keys',
        ]) {
          const sql = 'SELECT to_jsonb(t) AS row FROM ' + table + ' t ORDER BY 1';
          assert.deepEqual((await copy.query(sql)).rows, (await pool.query(sql)).rows);
        }
        await restore?.(pool, copy);
      } finally {
        await copy.end();
      }
      console.log('PostgreSQL migration, seed and separate restore passed');
    } finally {
      await pool.end();
    }
  } finally {
    if (id) docker('rm', '-f', id);
    docker('network', 'rm', network);
  }
}
if (import.meta.main) await isolated(async () => {});
