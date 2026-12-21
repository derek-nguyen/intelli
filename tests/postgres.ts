import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import pg from 'pg';
import assert from 'node:assert/strict';
import { migrate, records, seed, transaction } from '../server/db.ts';

export async function isolated(
  work: (pool: pg.Pool, connectAs: (user: string, password: string) => pg.Pool) => Promise<void>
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
      await migrate(pool);
      await migrate(pool);
      assert.equal((await pool.query('SELECT * FROM intelli_migrations')).rowCount, 1);
      await seed(pool, 'studio');
      await assert.rejects(seed(pool, 'studio'));
      await work(
        pool,
        (user, password) => new pg.Pool({ host: '127.0.0.1', port, user, password, database: 'postgres' })
      );
      const before = await transaction(pool, (db) => records(db, 'studio'));
      await pool.query('CREATE DATABASE recovered');
      docker(
        'exec',
        id,
        'sh',
        '-ec',
        'pg_dump -U postgres -Fc postgres -f /tmp/check.dump && pg_restore -U postgres -e -d recovered /tmp/check.dump'
      );
      const copy = connect('recovered');
      try {
        assert.deepEqual(await transaction(copy, (db) => records(db, 'studio')), before);
        const sql = 'SELECT * FROM intelli_events ORDER BY seq';
        assert.deepEqual((await copy.query(sql)).rows, (await pool.query(sql)).rows);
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
