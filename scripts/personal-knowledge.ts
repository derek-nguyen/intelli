import {hostPool} from '../server/host-db.ts';
import {initializeCollection} from '../server/host-worker.ts';
import { Worker } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { database, migrate } from '../server/db.ts';
import { heartbeat, importPersonal, processNext, scope } from '../server/personal-library.ts';
import { readExport } from '../server/personal-export.ts';
import { binding, delegation, fromFile } from '../server/remote-access.ts';
import type { Job } from '../server/knowledge.ts';

// Never fall back to the studio connection or a synthetic grant.
function authorized(job:Job) {
  try {
    const auth = binding.parse(fromFile(process.env.INTELLI_REMOTE_FILE));
    const grant = delegation.parse(fromFile(process.env.INTELLI_GRANTS_FILE));
    return !!grant.personal && grant.knowledge===job.collection && grant.clientId===job.client &&
      auth.clients.some(c=>c.id===job.client && Date.parse(c.expiresAt)>Date.now());
  } catch { return false; }
}

async function run() {
  process.umask(0o077);
  const [command,arg,...extra] = process.argv.slice(2);
  const url = process.env.INTELLI_PERSONAL_OPERATOR_URL;
  const hosted=command==='host' && arg===undefined;
  if (!hosted && (!url || new URL(url).pathname!=='/intelli_personal')) throw Error('Expected dedicated database');
  const pool = hosted ? hostPool('intelli_personal_owner') : database(url);
  try {
    if ((await pool.query('SELECT current_database() AS db')).rows[0].db!=='intelli_personal')
      throw Error('Expected dedicated database');
    if ((command==='import' || command==='restore') && arg && !extra.length) {
      await migrate(pool);
      const snapshot = command==='restore' ? readExport(arg) : JSON.parse(readFileSync(arg,'utf8'));
      console.log(await importPersonal(pool,snapshot));
      return;
    }
    if (!hosted && (command!=='run' || arg!==undefined)) throw Error('Expected run without output paths');
    const connection = await pool.connect();
    try {
      const locked = await connection.query("SELECT pg_try_advisory_lock(hashtextextended($1,3)) AS ok",[scope.join('/')]);
      if (!locked.rows[0].ok) throw Error('Another operator is running');
      // A disconnected lock holder must exit rather than race the replacement.
      connection.on('error',()=>process.exit(1));
      if (hosted) await initializeCollection(pool);
      if (process.env.INTELLI_KB_MODEL && process.env.INTELLI_MODEL_DOWNLOAD!=='off') {
        const start = () => {
          const worker = new Worker(new URL('../server/passage-index-worker.ts', import.meta.url),{workerData:{hosted}});
          worker.on('error', () => console.error('Passage index thread failed.'));
          worker.once('exit', () => setTimeout(start, 10000).unref());
        };
        start();
      }
      let cleanup = 0;
      for (;;) {
        if (hosted && Date.now() >= cleanup) {
          await pool.query(`DELETE FROM attachments.parts WHERE (actor,request) IN
            (SELECT actor,request FROM attachments.parts WHERE created < now() - interval '24 hours')`);
          cleanup = Date.now() + 60000;
        }
        const active = await processNext(pool,hosted ? job=>job.client.startsWith('agent-') : authorized);
        await heartbeat(pool);
        if (!active) await wait(1000);
      }
    } finally { connection.release(true); }
  } finally { await pool.end(); }
}

run().catch(()=>{
  console.error('Personal library operation failed. Check the dedicated database and input.');
  process.exit(1);
});
