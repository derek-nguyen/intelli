import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { join, dirname, isAbsolute, sep } from 'node:path';
import { mkdirSync, writeFileSync, realpathSync } from 'node:fs';
import type pg from 'pg';
import { digest, encoder, type Encoder } from './embedding.ts';
import { captureRecords, markdown, resolveLinks, type Document, type Note } from './markdown.ts';
import { transaction, lock } from './db.ts';

export interface Vault {
  owner: string;
  collection: string;
  repo: string;
}
export function gitBytes(cwd: string, ...args: string[]) {
  // Only local, operator-selected repositories. Never inherit credentials or hooks.
  return execFileSync(
    'git',
    [
      '-c',
      'core.hooksPath=/dev/null',
      '-c',
      'user.name=Intelli',
      '-c',
      'user.email=intelli@example.invalid',
      ...args,
    ],
    {
      cwd,
      env: {
        PATH: process.env.PATH,
        HOME: '/nonexistent',
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_ALLOW_PROTOCOL: 'file',
        GIT_TERMINAL_PROMPT: '0',
      },
      timeout: 15000,
      maxBuffer: 32 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
}
export const git = (cwd: string, ...args: string[]) =>
  gitBytes(cwd, ...args)
    .toString()
    .trim();
export const head = (v: Vault) => git(v.repo, 'rev-parse', '--verify', 'refs/heads/main^{commit}');
export function tree(repo: string, rev: string) {
  const files = new Map<string, string>();
  for (const entry of gitBytes(repo, 'ls-tree', '-rz', rev).toString().split('\0')) {
    if (!entry) continue;
    const match = /^100644 blob ([a-f0-9]+)\t([\s\S]+)$/.exec(entry);
    if (
      !match ||
      files.has(match[2]) ||
      match[2].includes('\\') ||
      match[2].includes('\uFFFD') ||
      match[2].split('/').some((p) => !p || p === '.' || p === '..' || p.toLowerCase() === '.git')
    )
      throw Error('Unsafe or unsupported vault entry');
    files.set(match[2], match[1]);
  }
  return files;
}
export function createExportDirectory(v: Vault, directory: string) {
  if (!isAbsolute(directory) || directory.split(sep).includes('..')) throw Error('Invalid destination');
  const parent = realpathSync(dirname(directory));
  const repo = realpathSync(v.repo);
  if (parent === repo || parent.startsWith(repo + sep)) throw Error('Cannot export into the vault');
  mkdirSync(directory, { mode: 0o700 });
}
export function exportVault(v: Vault, revision: string, directory: string) {
  if (!/^[a-f0-9]{40}$/.test(revision) || !isAbsolute(directory))
    throw Error('Expected full revision and absolute destination');
  git(v.repo, 'merge-base', '--is-ancestor', revision, head(v));
  const files = tree(v.repo, revision);
  createExportDirectory(v, directory);
  for (const [path, blob] of files) {
    const dest = join(directory, path);
    mkdirSync(dirname(dest), { recursive: true, mode: 0o700 });
    writeFileSync(dest, gitBytes(v.repo, 'cat-file', 'blob', blob), { flag: 'wx', mode: 0o600 });
  }
  return files.size;
}
export const currentSQL = `SELECT r.id,r.version,r.path,r.revision,r.recorded,
  r.document || jsonb_build_object('links',c.links) AS document
  FROM kb_current c JOIN kb_revisions r USING(owner,collection,id,version)
  WHERE c.owner=$1 AND c.collection=$2`;

function revisionNotes(repo: string, rev: string, previous: Note[], versions: Map<string, number>) {
  const files = tree(repo, rev);
  const byPath = new Map(previous.map((n) => [n.path, n]));
  const byCapture = captureRecords(previous);
  const recorded = git(repo, 'show', '-s', '--format=%cI', rev);
  const changed: Note[] = [],
    notes: Note[] = [];
  const moved = new Map<string, string[]>();
  for (const old of previous)
    if (!files.has(old.path)) {
      const key = digest(old.document.raw);
      moved.set(key, [...(moved.get(key) ?? []), old.path]);
    }
  const parsed: { path: string; document: Document }[] = [];
  for (const [path, blob] of files) {
    if (!path.endsWith('.md')) continue;
    const stored = byPath.get(path)?.document;
    if (stored?.blob === blob) {
      parsed.push({
        path,
        document: {
          ...stored,
          links: stored.links.map(({ target, anchor, alias, embed, start }) => ({
            target, anchor, alias, embed, start,
          })),
        },
      });
    } else {
      const raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
        gitBytes(repo, 'cat-file', 'blob', blob)
      );
      parsed.push({ path, document: { ...markdown(path, raw), blob } });
    }
  }
  const current = captureRecords(parsed);
  const used = new Set<string>();
  for (const { path, document: doc } of parsed) {
    const { raw, captureId: capture } = doc;
    const prior = capture ? byCapture.get(capture) : undefined;
    const paired = prior?.source || (capture && current.get(capture)?.source);
    // A role change can preserve identity for a move, never for a split into two notes.
    const previousCapture = paired
      ? [prior?.original, prior?.source].find((n) => n?.document.scope === doc.scope)
      : prior?.original;
    if (paired && prior && prior.original.document.captureFingerprint !== doc.captureFingerprint)
      throw Error('Capture fingerprint changed');
    const move = moved.get(digest(raw));
    if (!capture && move && move.length > 1 && !byPath.has(path)) throw Error('Ambiguous move');
    const old =
      previousCapture ??
      byPath.get(path) ??
      (move?.length === 1 ? byPath.get(move[0]) : undefined);
    if (old?.document.captureId && old.document.captureId !== capture)
      throw Error('Capture identity changed');
    const id = old?.id ?? randomUUID();
    if (used.has(id)) throw Error('Ambiguous note identity');
    used.add(id);
    if (old?.path === path && old.document.raw === raw) {
      notes.push({ ...old, document: doc });
    } else {
      const version = (versions.get(id) ?? 0) + 1;
      const note = { path, id, revision: rev, version, recorded, document: doc };
      changed.push(note);
      notes.push(note);
      versions.set(id, version);
    }
  }
  resolveLinks(notes, new Set(files.keys()));
  return { notes, changed };
}

// Construct a replacement off to the side. Only the final transaction changes visible content.
export async function refresh(pool: pg.Pool, v: Vault, model: Encoder = encoder, force = false) {
  const key = [v.owner, v.collection];
  const prev = (await pool.query('SELECT * FROM kb_collections WHERE owner=$1 AND collection=$2', key))
    .rows[0];
  const stamp = model.version + ':passages-v1';
  let revision: string;
  try {
    revision = head(v);
    if (
      !force &&
      prev?.revision === revision &&
      prev.model === stamp &&
      prev.dimensions === model.dimensions
    ) {
      await pool.query(
        'UPDATE kb_collections SET stale=false,checked_at=now() WHERE owner=$1 AND collection=$2 AND revision=$3',
        [...key, revision]
      );
      return revision;
    }
  } catch {
    await stale(pool, v);
    throw Error('Cannot confirm Git revision');
  }
  await stale(pool, v);
  if (prev) git(v.repo, 'merge-base', '--is-ancestor', prev.revision, revision);
  const commits = git(
    v.repo,
    'rev-list',
    '--first-parent',
    '--reverse',
    prev ? prev.revision + '..' + revision : revision
  )
    .split('\n')
    .filter(Boolean);
  let notes = (await pool.query<Note>(currentSQL, key)).rows;
  if (force && prev) {
    const files = tree(v.repo, prev.revision);
    for (const note of notes) {
      const blob = files.get(note.path);
      if (!blob || blob !== note.document.blob) throw Error('Mapping does not match Git');
      const raw = gitBytes(v.repo, 'cat-file', 'blob', blob).toString();
      if (raw !== note.document.raw) throw Error('Unexpected stored revision');
      note.document = { ...markdown(note.path, raw), blob };
    }
    captureRecords(notes);
    resolveLinks(notes, new Set(files.keys()));
  }
  const versions = new Map(notes.map((n) => [n.id, n.version]));
  const additions: Note[] = [];
  for (const commit of commits) {
    const next = revisionNotes(v.repo, commit, notes, versions);
    notes = next.notes;
    additions.push(...next.changed);
  }
  const sameModel = prev?.model === stamp && prev.dimensions === model.dimensions;
  const known = new Set<string>(
    sameModel
      ? (
          await pool.query('SELECT fingerprint FROM kb_vectors WHERE owner=$1 AND collection=$2', key)
        ).rows.map((r) => r.fingerprint)
      : []
  );
  const vectors = new Map<string, number[]>(),
    live = new Set<string>();
  for (const { document } of notes)
    for (const p of document.passages) {
      live.add(p.fingerprint);
      if (!known.has(p.fingerprint) && !vectors.has(p.fingerprint)) {
        const vector = await model.encode(p.text || document.title);
        if (vector.length !== model.dimensions || !vector.every(Number.isFinite))
          throw Error('Invalid vector');
        vectors.set(p.fingerprint, vector);
      }
    }
  await transaction(pool, async (db) => {
    await lock(db, v.owner);
    const latest = (
      await db.query('SELECT generation FROM kb_collections WHERE owner=$1 AND collection=$2', key)
    ).rows[0];
    if (latest?.generation !== prev?.generation || head(v) !== revision) throw Error('Snapshot changed');
    for (const n of additions)
      await db.query('INSERT INTO kb_revisions VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [
        ...key,
        n.id,
        n.version,
        n.revision,
        n.path,
        n.recorded,
        n.document,
      ]);
    await db.query('DELETE FROM kb_current WHERE owner=$1 AND collection=$2', key);
    for (const n of notes)
      await db.query('INSERT INTO kb_current(owner,collection,id,version,links) VALUES ($1,$2,$3,$4,$5)', [
        ...key,
        n.id,
        n.version,
        JSON.stringify(n.document.links),
      ]);
    await db.query(
      'DELETE FROM kb_vectors WHERE owner=$1 AND collection=$2 AND NOT (fingerprint=ANY($3::text[]))',
      [...key, sameModel ? [...live] : []]
    );
    for (const [fingerprint, vector] of vectors)
      await db.query('INSERT INTO kb_vectors VALUES ($1,$2,$3,$4)', [...key, fingerprint, vector]);
    await db.query(
      `INSERT INTO kb_collections VALUES ($1,$2,$3,$4,$5,$6,now(),false)
      ON CONFLICT(owner,collection) DO UPDATE SET generation=$3,revision=$4,model=$5,dimensions=$6,checked_at=now(),stale=false`,
      [...key, randomUUID(), revision, stamp, model.dimensions]
    );
  });
  return revision;
}
export async function stale(pool: pg.Pool, v: Vault) {
  await pool.query('UPDATE kb_collections SET stale=true WHERE owner=$1 AND collection=$2', [
    v.owner,
    v.collection,
  ]);
}
