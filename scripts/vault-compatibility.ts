import { writeFileSync } from 'node:fs';
import { posix } from 'node:path';
import { captureRecords, markdown, resolveLinks, type Note } from '../server/markdown.ts';
import { git, gitBytes, head, tree } from '../server/vault.ts';

type Location = { path: string; start: number };

function checkRepository(repo: string) {
  // A partial clone can fetch missing objects even during read-only Git commands.
  const settings = git(repo, 'config', '--null', '--name-only', '--list').split('\0');
  if (
    settings.some((key) => /^(extensions\.partialclone|remote\..*\.(?:promisor|partialclonefilter))$/i.test(key)) ||
    git(repo, 'rev-parse', '--show-prefix') ||
    git(repo, 'replace', '--list')
  )
    throw Error();
}

function checkRevision(repo: string, revision: string) {
  const main = head({ repo, owner: '', collection: '' });
  if (revision.length !== main.length || git(repo, 'cat-file', '-t', revision) !== 'commit')
    throw Error();
  git(repo, 'merge-base', '--is-ancestor', revision, main);
}

// The shared tree() flattens paths into a Map. Inspect immediate children
// first so malformed names, duplicates and empty directories cannot disappear.
function checkDirectories(repo: string, revision: string) {
  const pending = [revision + '^{tree}'];
  const visited = new Set<string>();
  while (pending.length) {
    const dir = pending.pop()!;
    if (visited.has(dir)) continue;
    visited.add(dir);
    const entries = gitBytes(repo, 'ls-tree', '-z', dir).toString().split('\0');
    if (entries.pop() !== '' || !entries.length) throw Error();
    const names = new Set<string>();
    for (const entry of entries) {
      const child = /^(040000 tree|100644 blob) ([a-f0-9]+)\t([^/]+)$/.exec(entry);
      if (!child || names.has(child[3])) throw Error();
      names.add(child[3]);
      if (child[1] === '040000 tree') {
        if (git(repo, 'cat-file', '-t', child[2]) !== 'tree') throw Error();
        pending.push(child[2]);
      }
    }
  }
}

function report(repo: string, revision: string, files: Map<string, string>) {
  const notes: Note[] = [];
  const basenames = new Map<string, string[]>();
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  let savedViews = 0;
  for (const [path, blob] of files) {
    // ls-tree infers types from modes, and cat-file blob can dereference a tag.
    if (git(repo, 'cat-file', '-t', blob) !== 'blob') throw Error();
    if (!path.endsWith('.md')) {
      if (path.endsWith('.base')) savedViews++;
      continue;
    }
    const raw = decoder.decode(gitBytes(repo, 'cat-file', 'blob', blob));
    const document = markdown(path, raw);
    notes.push({ path, id: path, revision, version: 1, recorded: '', document });
    const name = posix.basename(path);
    const paths = basenames.get(name) ?? [];
    paths.push(path);
    basenames.set(name, paths);
  }

  const captures = captureRecords(notes);
  resolveLinks(notes, new Set(files.keys()));
  const duplicateBasenames = [...basenames.values()].filter((paths) => paths.length > 1);
  const unresolvedOrAmbiguousLinks: Location[] = [];
  const brokenEmbeds: Location[] = [];
  const missingAttachments: Location[] = [];
  // A dotted name can still identify a note or alias with a missing anchor.
  // Ask the resolver whether it would accept the target as a file if present.
  const possibleAssets = new Set<string>();
  const probes = notes.map((note) => {
    const links = [];
    for (const link of note.document.links) {
      if (link.id || link.asset) continue;
      const location = { path: note.path, start: link.start };
      (link.embed ? brokenEmbeds : unresolvedOrAmbiguousLinks).push(location);
      const extension = posix.extname(link.target);
      if (extension && extension.toLowerCase() !== '.md') {
        possibleAssets.add(link.target);
        links.push({ ...link });
      }
    }
    return { ...note, document: { ...note.document, links } };
  });
  if (possibleAssets.size) {
    resolveLinks(probes, possibleAssets);
    for (const { path, document } of probes)
      for (const link of document.links)
        if (link.asset) missingAttachments.push({ path, start: link.start });
  }
  return {
    counts: {
      notes: notes.length,
      promotedPairs: [...captures.values()].filter((record) => record.source).length,
      attachmentsOrSidecars: files.size - notes.length - savedViews,
      savedViews,
      duplicateBasenames: duplicateBasenames.length,
      unresolvedOrAmbiguousLinks: unresolvedOrAmbiguousLinks.length,
      brokenEmbeds: brokenEmbeds.length,
      missingAttachments: missingAttachments.length,
    },
    duplicateBasenames,
    unresolvedOrAmbiguousLinks,
    brokenEmbeds,
    missingAttachments,
  };
}

const [repo, revision, ...extra] = process.argv.slice(2);
let failure = 'Expected a complete local repository root without replacement refs.';
try {
  if (!repo || extra.length) throw Error();
  checkRepository(repo);
  failure = 'Expected a full commit on the ancestry of main.';
  if (!/^[a-f0-9]{40}$/.test(revision)) throw Error();
  checkRevision(repo, revision);
  failure = 'Unsafe or unsupported vault entry, or unreadable tree.';
  checkDirectories(repo, revision);
  const files = tree(repo, revision);
  failure = 'Unreadable vault blob or unsupported Markdown note.';
  writeFileSync(1, JSON.stringify(report(repo, revision, files), null, 2) + '\n');
} catch {
  // Git and parser exceptions can include absolute paths and private source text.
  writeFileSync(2, failure + '\n');
  process.exitCode = 1;
}
