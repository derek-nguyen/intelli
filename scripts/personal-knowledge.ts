import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { database, migrate } from '../server/db.ts';
import { heartbeat, importPersonal, processNext, scope } from '../server/personal-library.ts';
import { projectPersonal, readExport } from '../server/personal-export.ts';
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
  const [command,arg,dest] = process.argv.slice(2);
  const url = process.env.INTELLI_PERSONAL_OPERATOR_URL;
  if (!url || new URL(url).pathname!=='/intelli_personal') throw Error('Expected dedicated database');
  const pool = database(url);
  try {
    if ((await pool.query('SELECT current_database() AS db')).rows[0].db!=='intelli_personal')
      throw Error('Expected dedicated database');
    if ((command==='import' || command==='restore') && arg && !dest) {
      await migrate(pool);
      const snapshot = command==='restore' ? readExport(arg) : JSON.parse(readFileSync(arg,'utf8'));
      console.log(await importPersonal(pool,snapshot));
      return;
    }
    if (!arg || !dest || !['project','run'].includes(command)) throw Error('Expected view and export paths');
    if (command==='project') {
      console.log(await projectPersonal(pool,arg,dest));
      return;
    }
    const connection = await pool.connect();
    try {
      const locked = await connection.query("SELECT pg_try_advisory_lock(hashtextextended($1,3)) AS ok",[scope.join('/')]);
      if (!locked.rows[0].ok) throw Error('Another operator is running');
      // A disconnected lock holder must exit rather than race the replacement.
      connection.on('error',()=>process.exit(1));
      let published = '';
      for (;;) {
        const active = await processNext(pool,authorized);
        const revision = await heartbeat(pool);
        if (revision!==published || !existsSync(join(arg,'library.json')) || !existsSync(join(dest,'current'))) {
          const result = await projectPersonal(pool,arg,dest);
          published = result.revision;
          console.log(result);
        }
        if (!active) await wait(1000);
      }
    } finally { connection.release(true); }
  } finally { await pool.end(); }
}

run().catch(()=>{
  console.error('Personal library operation failed. Check the dedicated database, input and output directories.');
  process.exitCode=1;
});
