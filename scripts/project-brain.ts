// Run separately from the network-facing reader. Only regular committed note blobs cross the boundary.
import {gitFor, readLibrary} from './library-notes.ts';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [repo, directory] = process.argv.slice(2);
const git = gitFor(repo);
const revision = git(['rev-parse','--verify','refs/heads/main^{commit}']).toString().trim();
const target = join(directory, 'library.json');
if (existsSync(target) && readFileSync(target,'utf8').startsWith('{"format":3,"revision":"' + revision + '"')) process.exit(0);

const {items} = readLibrary(git,revision);
// One history walk at projection time keeps Git out of the network-facing reader.
// -z separates paths, with an extra NUL immediately before each commit timestamp.
const changes = new Map<string,string>();
const log = git(['log', '--format=%x00%ct', '--name-only', '--no-renames', '-z', revision, '--', '*.md']);
for (const commit of log.toString().split('\0\0')) {
  const [seconds, ...paths] = commit.replace(/^\0/, '').split('\0');
  if (!seconds) continue;
  const timestamp = new Date(Number(seconds) * 1000).toISOString();
  for (const file of paths) {
    const name = file.replace(/^\n/, '');
    if (name && !changes.has(name)) changes.set(name, timestamp);
  }
}
const notes = items.map(({oid,path,raw,noteId,key}) => {
  const id = createHash('sha256').update(path).update('\0').update(oid).digest('hex');
  const title = /^title:\s*([^\r\n]+)$/mi.exec(raw.split(/\r?\n---\s*\r?\n/,1)[0].slice(0,2048))?.[1]
    ?.trim().replace(/^["']|["']$/g,'') || /^# (.+)$/m.exec(raw)?.[1] || path.split('/').pop()!.slice(0,-3);
  return {path,id,noteId,key,title,raw,updated:changes.get(path)};
});
writeFileSync(target+'.next',JSON.stringify({format:3,revision,notes}),{mode:0o600});
renameSync(target+'.next',target);
console.log('Indexed',notes.length,'notes at',revision.slice(0,10));
