import { execFile } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, sep } from 'node:path';
import { promisify } from 'node:util';
import type pg from 'pg';
import { z } from 'zod';
import { id } from './contracts.ts';
import { configuration, database } from './db.ts';
import { delegated } from './remote-access.ts';
import { publish, type Policy } from './publisher.ts';
import { exportWithSummaries } from './knowledge-export.ts';
import { exportVault, git, stale } from './vault.ts';

const absolute = z
  .string()
  .refine(isAbsolute)
  .transform((s) => realpathSync(s));
const config = z.strictObject({
  owner: id,
  collection: id,
  repo: absolute,
  synthetic: z.literal(true),
  authority: z.enum(['local', 'remote']),
  gate: absolute,
});
const verdict = z.strictObject({
  revision: z.string().regex(/^[a-f0-9]{40}$/),
  decision: z.enum(['pass', 'pending', 'reject']),
  feedback: z.string().max(500).optional(),
});

function settings() {
  const path = process.env.INTELLI_KB_CONFIG!;
  const initial = readFileSync(path, 'utf8');
  const v = config.parse(JSON.parse(initial));
  if (v.gate.startsWith(v.repo + sep) || git(v.repo, 'rev-parse', '--is-bare-repository') !== 'true')
    throw Error('Expected a synthetic bare vault and separate trusted gate');
  const policy: Policy = {
    authorized(job) {
      try {
        if (readFileSync(path, 'utf8') !== initial) return false;
        if (v.authority === 'remote') return delegated(job.owner, job.client, job.collection);
        const local = configuration();
        return (
          local.owner === job.owner &&
          local.clients.some((c) => !c.reviewer && c.id === job.client && c.knowledge === job.collection)
        );
      } catch {
        return false;
      }
    },
    async check(stage, repo, revision, job) {
      const { stdout } = await promisify(execFile)(v.gate, [stage, repo, revision, job.base, job.id], {
        timeout: 30000,
        maxBuffer: 4096,
        cwd: '/',
        env: { PATH: process.env.PATH, HOME: '/nonexistent', GIT_CONFIG_NOSYSTEM: '1' },
      });
      return verdict.parse(JSON.parse(stdout));
    },
  };
  return { v, policy };
}

export function startPublisher(pool: pg.Pool) {
  let closed = false;
  let timer: NodeJS.Timeout;
  const run = async () => {
    try {
      const { v, policy } = settings();
      await publish(pool, v, policy).catch(async (error) => {
        await stale(pool, v);
        throw error;
      });
    } catch {
      console.error('Knowledge publisher unavailable. Check private configuration and receipts.');
    }
    if (!closed) timer = setTimeout(run, 15000);
  };
  void run();
  return () => {
    closed = true;
    clearTimeout(timer);
  };
}

if (import.meta.main) {
  try {
    const { v, policy } = settings();
    const [action, revision, directory] = process.argv.slice(2);
    if (action === 'export' && revision && directory) {
      console.log('Exported %d files.', exportVault(v, revision, directory));
    } else if (action === 'run' || (action === 'export-with-summaries' && revision && directory)) {
      const pool = database();
      try {
        if (action === 'run') await publish(pool, v, policy);
        else console.log('Exported %d files with summaries.', await exportWithSummaries(pool, v, revision, directory));
      } finally {
        await pool.end();
      }
    } else throw Error('Invalid command');
  } catch {
    console.error('Knowledge operation failed. Check configuration, gate, revision and destination.');
    process.exitCode = 1;
  }
}
