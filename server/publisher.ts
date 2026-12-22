import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { stringify } from 'yaml';
import type pg from 'pg';
import { digest, encoder, type Encoder } from './embedding.ts';
import { events, grants, required, saveInput, validateEdits, type Job } from './knowledge.ts';
import { captureRecords, markdown, type Note } from './markdown.ts';
import { currentSQL, git, gitBytes, head, refresh, stale, tree, type Vault } from './vault.ts';

export type Stage = 'validate' | 'branch' | 'review' | 'main';
export interface Policy {
  authorized: (job: Job) => boolean;
  check: (
    stage: Stage,
    repo: string,
    revision: string,
    job: Job
  ) => Promise<{
    revision: string;
    decision: 'pass' | 'pending' | 'reject';
    feedback?: string;
  }>;
}

function changes(notes: Note[], job: Job) {
  validateEdits(notes, job.payload);
  const date = job.created.toISOString();
  const files = new Map<string, string>(),
    targets = new Map<string, string>();
  for (const n of notes) targets.set(n.id, n.path);
  for (const [key, record] of captureRecords(notes)) targets.set(key, record.original.path);
  const paths: string[] = [];
  for (const e of job.payload.edits) {
    if (e.op !== 'capture') continue;
    const path = targets.get(e.captureId) ?? (e.source ? 'sources/' : 'inbox/') + e.captureId + '.md';
    paths.push(path);
    if (targets.has(e.captureId)) continue;
    if (notes.some((n) => n.path === path)) throw Error('Occupied destination');
    targets.set(e.captureId, path);
    const header = stringify({
      title: e.title,
      type: e.source ? 'source' : 'capture',
      source: e.source,
      date: e.date,
      captured: date,
      'Capture ID': e.captureId,
      'Capture fingerprint': digest(e.text),
    });
    files.set(path, '---\n' + header + '---\n' + e.text);
  }
  const link = (path: string) => '[[' + path.slice(0, -3) + ']]';
  const reason = job.payload.reason.replace(/[\r\n]+/g, ' ');
  for (const e of job.payload.edits) {
    if (e.op !== 'revise') continue;
    const n = notes.find((n) => n.id === e.id)!;
    const { raw, bodyStart } = n.document;
    const start = raw.indexOf(e.before, bodyStart);
    const references = e.evidence.map((key) => link(targets.get(key)!)).join(', ');
    files.set(
      n.path,
      raw.slice(0, start) +
        e.after +
        raw.slice(start + e.before.length) +
        '\n\nAmended ' +
        date.slice(0, 10) +
        ' — ' +
        reason +
        ' (' +
        references +
        ')\n'
    );
    paths.push(n.path);
  }
  if (files.size) {
    const append = (path: string, title: string, entry: string) => {
      const original = notes.find((n) => n.path === path)?.document.raw ?? '---\ntitle: ' + title + '\n---\n';
      files.set(path, original + '\n- ' + entry + '\n');
    };
    const changed = [...files.keys()];
    const index = notes.find((n) => n.path === 'index.md');
    const listed = new Set(index?.document.links.map((item) => item.id));
    const indexed = new Set(notes.filter((n) => listed.has(n.id)).map((n) => n.path));
    const additions = changed.filter((path) => !indexed.has(path));
    if (additions.length) append('index.md', 'Index', additions.map(link).join(', '));
    append('log.md', 'Log', date + ' — ' + reason + ' — ' + changed.map(link).join(', '));
  }
  return { paths, files };
}

// Write the index directly. No vault hooks, checkout filters, scripts or dirty author files run here.
function prepare(dir: string, v: Vault, base: string, files: Map<string, string>) {
  git(
    dir,
    'clone',
    '-q',
    '--no-local',
    '--no-checkout',
    '--single-branch',
    '--branch',
    'main',
    '--',
    v.repo,
    '.'
  );
  if (git(dir, 'rev-parse', 'HEAD') !== base) throw Error('Head moved');
  const expected = tree(dir, base);
  git(dir, 'read-tree', base);
  for (const [path, body] of files) {
    markdown(path, body);
    const scratch = join(dir, 'content');
    writeFileSync(scratch, body, { mode: 0o600 });
    const hash = git(dir, 'hash-object', '-w', '--no-filters', scratch);
    git(dir, 'update-index', '--add', '--cacheinfo', '100644', hash, path);
    expected.set(path, hash);
  }
  const revision = git(
    dir,
    'commit-tree',
    git(dir, 'write-tree'),
    '-p',
    base,
    '-m',
    'docs: update knowledge notes'
  );
  if (!isDeepStrictEqual(tree(dir, revision), expected)) throw Error('Unexpected candidate');
  return revision;
}

const terminal = ['verified', 'conflict', 'rejected', 'revoked'];
export async function publish(pool: pg.Pool, v: Vault, policy: Policy, model: Encoder = encoder) {
  const db = await pool.connect();
  const scope = [v.owner, v.collection];
  const key = JSON.stringify(scope);
  const lock = 'hashtextextended($1,1)';
  try {
    if (!(await db.query('SELECT pg_try_advisory_lock(' + lock + ') AS acquired', [key])).rows[0].acquired)
      return;
    const jobs = (
      await db.query<Job>(
        `SELECT r.* FROM kb_requests r WHERE owner=$1 AND collection=$2
      AND COALESCE((SELECT event->>'status' FROM kb_journal WHERE job=r.id ORDER BY seq DESC LIMIT 1),'queued')<>ALL($3)
      ORDER BY created,id`,
        [...scope, terminal]
      )
    ).rows;
    for (const job of jobs) {
      const history = await events(db, job.id);
      const latest = history.at(-1);
      const branch = 'refs/heads/intelli/' + job.id;
      let candidate: string | undefined = latest?.candidate;
      let stage = 'prepare';
      const record = async (status: string, more: object = {}) => {
        const event = { status, stage, candidate, branch, ...more };
        const { recorded, ...prior } = latest ?? {};
        if (!isDeepStrictEqual(prior, JSON.parse(JSON.stringify(event))))
          await db.query('INSERT INTO kb_journal(job,event) VALUES ($1,$2)', [job.id, event]);
      };
      const allowed = async () => {
        const g = await grants(db, job);
        return (
          policy.authorized(job) &&
          Object.entries(job.grants).every(([op, id]) => g[op as keyof typeof g] === id) &&
          isDeepStrictEqual(required(g, job.payload), job.grants)
        );
      };
      const check = async (phase: Stage, repo: string, revision: string) => {
        stage = phase;
        const result = await policy.check(phase, repo, revision, job);
        const exact = result.revision === revision;
        if (exact && result.decision === 'pass') return true;
        await record(
          phase === 'main'
            ? 'merged'
            : exact && result.decision === 'reject'
              ? 'rejected'
              : phase === 'review'
                ? 'held'
                : 'pending',
          { feedback: exact ? result.feedback : undefined }
        );
        return false;
      };
      let merged = false;
      try {
        job.payload = saveInput.parse(job.payload);
        const current = head(v);
        const pending = () => git(v.repo, 'for-each-ref', '--format=%(objectname)', branch);
        if (candidate) {
          try {
            git(v.repo, 'merge-base', '--is-ancestor', candidate, current);
            merged = true;
          } catch {
            /* not yet on main */
          }
        }
        if (!merged) {
          if (!(await allowed())) {
            await record('revoked');
            continue;
          }
          if (current !== job.base) {
            await record('conflict');
            continue;
          }
          const notes = (await db.query<Note>(currentSQL, scope)).rows;
          const { paths, files } = changes(notes, job);
          if (!files.size) {
            await record('verified', {
              revision: current,
              ids: notes.filter((n) => paths.includes(n.path)).map((n) => n.id),
            });
            continue;
          }
          if (!pending()) {
            const dir = mkdtempSync(join(tmpdir(), 'intelli-save-'));
            try {
              candidate = prepare(dir, v, job.base, files);
              if (!(await check('validate', dir, candidate))) continue;
              stage = 'push';
              if (!(await allowed())) {
                await record('revoked');
                continue;
              }
              if (head(v) !== job.base || pending()) {
                await record('conflict');
                continue;
              }
              await record('prepared', { paths });
              if (!(await allowed())) {
                await record('revoked');
                continue;
              }
              git(dir, 'push', '-q', 'origin', candidate + ':' + branch);
            } finally {
              rmSync(dir, { recursive: true, force: true });
            }
          }
          if (!candidate || pending() !== candidate) {
            await record('conflict');
            continue;
          }
          if (!(await allowed())) {
            await record('revoked');
            continue;
          }
          if (!(await check('branch', v.repo, candidate))) continue;
          if (job.payload.hold && !(await check('review', v.repo, candidate))) continue;
          stage = 'merge';
          await stale(pool, v);
          if (!(await allowed())) {
            await record('revoked');
            continue;
          }
          if (
            head(v) !== job.base ||
            pending() !== candidate ||
            git(v.repo, 'rev-parse', candidate + '^') !== job.base
          ) {
            await record('conflict');
            continue;
          }
          // Atomic compare-and-swap on the protected synthetic bare remote.
          git(v.repo, 'update-ref', 'refs/heads/main', candidate, job.base);
          merged = true;
        }
        if (!candidate) throw Error('Missing candidate');
        await stale(pool, v);
        if (!(await check('main', v.repo, candidate))) return;
        stage = 'index';
        await refresh(pool, v, model);
        const paths =
          history.find((e) => e.paths)?.paths ?? (await events(db, job.id)).find((e) => e.paths)?.paths;
        const readback = await db.query<Note>(
          'SELECT * FROM kb_revisions WHERE owner=$1 AND collection=$2 AND revision=$3',
          [...scope, candidate]
        );
        const rows = readback.rows;
        if (
          !rows.length ||
          rows.some((n) => gitBytes(v.repo, 'show', candidate + ':' + n.path).toString() !== n.document.raw)
        )
          throw Error('Readback failed');
        const ids = (
          await db.query(
            `SELECT id FROM kb_revisions WHERE owner=$1 AND collection=$2
          AND path=ANY($3) AND revision=$4`,
            [...scope, paths, candidate]
          )
        ).rows.map((r) => r.id);
        for (const path of paths)
          if (!rows.some((n) => n.path === path)) {
            // An identical capture reused in the batch has no new revision.
            const original = (
              await db.query(
                "SELECT id FROM kb_revisions WHERE owner=$1 AND collection=$2 AND path=$3 AND document->>'blob'=$4 LIMIT 1",
                [...scope, path, tree(v.repo, candidate).get(path)]
              )
            ).rows[0];
            if (original) ids.push(original.id);
          }
        if (ids.length !== paths.length) throw Error('Missing targets');
        await record('verified', { revision: candidate, ids });
      } catch {
        await record(merged ? 'merged' : 'blocked');
        if (merged || stage === 'merge') return;
      }
    }
    await refresh(pool, v, model);
  } finally {
    try {
      await db.query('SELECT pg_advisory_unlock(' + lock + ')', [key]);
    } finally {
      db.release();
    }
  }
}
