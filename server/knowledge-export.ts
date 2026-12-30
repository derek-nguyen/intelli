import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type pg from 'pg';
import { publications } from './activity.ts';
import { transaction } from './db.ts';
import { createExportDirectory, exportVault, head, tree, type Vault } from './vault.ts';

// Stored content must stay literal, even in a link label or a log entry.
function literal(value: string) {
  return value.replace(/\s+/gu, ' ').replace(/[&<>\[\]\\`*_~|!#$^]/g, (c) => `&#${c.charCodeAt(0)};`);
}
// Escape the marker too, so a literal %20 cannot look like an encoded space.
function displayPath(path: string): string {
  return literal(path.replace(/%|\s+/gu, (run: string, offset: number) =>
    run === ' ' && offset > 0 ? run : encodeURIComponent(run)
  ));
}
function link(path: string) {
  return path.split('/').map((s) =>
    encodeURIComponent(s).replace(/[()]/g, (c) => '%' + c.charCodeAt(0).toString(16))
  ).join('/');
}

export async function exportWithSummaries(pool: pg.Pool, v: Vault, revision: string, directory: string) {
  if (revision !== head(v)) throw Error('Expected current head');
  const files = tree(v.repo, revision);
  const { rows, published } = await transaction(pool, async (db) => {
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    const scope = [v.owner, v.collection];
    const snapshot = await db.query(
      `SELECT 1 FROM kb_collections WHERE owner=$1 AND collection=$2 AND revision=$3
         AND NOT stale AND checked_at >= now()-interval '1 minute'`,
      [...scope, revision]
    );
    if (!snapshot.rowCount) throw Error('Refresh the index first');
    const revisions = await db.query<{
      id: string; version: number; path: string; revision: string; recorded: Date;
      title: string; blob: string; is_current: boolean;
    }>(
      `SELECT r.id,r.version,r.path,r.revision,r.recorded,r.document->>'title' AS title,
              r.document->>'blob' AS blob,c.id IS NOT NULL AS is_current
         FROM kb_revisions r LEFT JOIN kb_current c USING(owner,collection,id,version)
        WHERE r.owner=$1 AND r.collection=$2 ORDER BY r.recorded DESC,r.revision,r.path`,
      scope
    );
    return { rows: revisions.rows, published: await publications(db, v, 'operator') };
  });
  const notes = rows.filter((r) => r.is_current).sort((a, b) => a.path.localeCompare(b.path));
  const paths = new Set([...files.keys()].filter((path) => path.endsWith('.md')));
  const index = ['# Knowledge index', '', `Snapshot ${revision}`, ''];
  for (const note of notes) {
    if (!paths.delete(note.path) || files.get(note.path) !== note.blob) throw Error('Index mismatch');
    index.push(`- [${literal(note.title)}](vault/${link(note.path)}) — ${displayPath(note.path)}`);
  }
  const log = ['# Note history', '', `Snapshot ${revision}`, ''];
  for (const r of rows) {
    const info = published(r.revision, r.id);
    log.push(`- ${r.recorded.toISOString()} — ${displayPath(r.path)} · ${r.id} v${r.version} · ${r.revision}`);
    if (info) {
      log.push(`  - Requested by ${literal(info.client)} at ${info.requestedAt} — ${literal(info.reason)}`,
        `  - Verified at ${info.verifiedAt} · receipt ${info.receiptId}`);
    }
  }
  if (paths.size || revision !== head(v)) throw Error('Index mismatch');
  createExportDirectory(v, directory);
  const count = exportVault(v, revision, join(directory, 'vault'));
  const options = { flag: 'wx', mode: 0o600 };
  writeFileSync(join(directory, 'index.md'), index.join('\n') + '\n', options);
  writeFileSync(join(directory, 'log.md'), log.join('\n') + '\n', options);
  return count;
}
