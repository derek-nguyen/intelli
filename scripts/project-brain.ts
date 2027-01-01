// Run separately from the network-facing reader. Only regular committed note blobs cross the boundary.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [repo, directory] = process.argv.slice(2);
const git = (args: string[], input?: string) => execFileSync('git', ['--no-replace-objects', '-C', repo, ...args],
  {input, maxBuffer: 64 * 1024 * 1024});
const revision = git(['rev-parse','--verify','refs/heads/main^{commit}']).toString().trim();
const target = join(directory, 'library.json');
if (existsSync(target) && readFileSync(target,'utf8').startsWith('{"format":2,"revision":"' + revision + '"')) process.exit(0);

const entries = git(['ls-tree','-rz',revision]).toString().split('\0').flatMap(line => {
  const match = /^100(?:644|755) blob ([a-f0-9]+)\t([^\x00-\x1f]+\.md)$/i.exec(line);
  if (!match) return [];
  const [,oid,path] = match;
  if (!/^(?:(?:areas|wiki|inbox|people|projects|sources|archive|assets)\/|(?:home|index|notion-links|catalog|log|schema)\.md$)/.test(path)
      || path.split('/').some(part => part.startsWith('.'))) return [];
  return [{oid,path}];
});
if (!entries.length) throw Error('Empty projection');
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
const data = git(['cat-file','--batch'], entries.map(e => e.oid + '\n').join(''));
let cursor = 0;
const decoder = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
const notes = entries.map(({oid,path}) => {
  const end = data.indexOf(10,cursor);
  const [hash,kind,size] = data.toString('ascii',cursor,end).split(' ');
  if (hash !== oid || kind !== 'blob' || !/^\d+$/.test(size)) throw Error('Unexpected Git object');
  cursor = end + 1 + Number(size);
  if (data[cursor++] !== 10) throw Error('Truncated blob');
  const raw = decoder.decode(data.subarray(end+1,cursor-1));
  const id = createHash('sha256').update(path).update('\0').update(oid).digest('hex');
  const title = /^title:\s*([^\r\n]+)$/mi.exec(raw.split(/\r?\n---\s*\r?\n/,1)[0].slice(0,2048))?.[1]
    ?.trim().replace(/^["']|["']$/g,'') || /^# (.+)$/m.exec(raw)?.[1] || path.split('/').pop()!.slice(0,-3);
  return {path,id,title,raw,updated:changes.get(path)};
});
writeFileSync(target+'.next',JSON.stringify({format:2,revision,notes}),{mode:0o600});
renameSync(target+'.next',target);
console.log('Indexed',notes.length,'notes at',revision.slice(0,10));
