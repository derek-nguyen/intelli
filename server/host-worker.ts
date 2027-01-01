import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type pg from 'pg';
import { migrate } from './db.ts';
import { hostPool } from './host-db.ts';
import { importPersonal } from './personal-library.ts';
import { installModel } from '../scripts/knowledge-model.ts';
import { setTimeout as wait } from 'node:timers/promises';

async function provisionModel() {
  for (;;) {
    try {
      await installModel(process.env.INTELLI_KB_MODEL!);
      return;
    } catch {
      console.error(
        'Model download unavailable. Retrying in five minutes. Literal search remains available.',
      );
      await wait(300000);
    }
  }
}

// Called only by the worker holding the collection lock.
export async function initializeCollection(pool: pg.Pool) {
  await migrate(pool);
  if (!(await pool.query('SELECT 1 FROM kb_collections LIMIT 1')).rowCount) {
    const hex = (size: number) => randomBytes(size).toString('hex');
    await importPersonal(pool, {
      format: 3,
      revision: hex(20),
      notes: [
        {
          noteId: randomUUID(),
          key: hex(12),
          id: hex(32),
          path: 'inbox/welcome.md',
          title: 'Welcome to Intelli',
          raw: '# Welcome to Intelli\n\nConnect your first agent in Settings to save and find notes here.\n',
          updated: new Date().toISOString(),
        },
      ],
    });
  }
  await pool.query(readFileSync(new URL('../deploy/knowledge/host.sql', import.meta.url), 'utf8'));
  if (process.env.INTELLI_MODEL_DOWNLOAD === 'auto') void provisionModel();
}

if (import.meta.main) {
  const pool = hostPool('intelli_personal_owner');
  try {
    const { rowCount } = await pool.query(
      "SELECT 1 FROM kb_collections WHERE owner='personal' AND collection='personal' AND NOT stale AND checked_at > now()-interval '1 minute'",
    );
    if (!rowCount) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
