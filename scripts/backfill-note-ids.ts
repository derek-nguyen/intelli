// Run only in a private, clean source checkout. This command never stages or commits.
import {randomUUID} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import {gitFor,readLibrary,registry,withIdentity} from './library-notes.ts';

const {positionals:[directory,...extra],values} = parseArgs({
  allowPositionals:true, options:{write:{type:'boolean'}, 'dry-run':{type:'boolean'}, policy:{type:'string'}}
});
if (!directory || extra.length || (values.write && values['dry-run'])) {
  throw Error('Usage: node scripts/backfill-note-ids.ts CHECKOUT [--policy JSON] [--dry-run | --write]');
}
const policy = values.policy ? JSON.parse(readFileSync(values.policy,'utf8')) : {frozen:[],generated:[]};
if (!Array.isArray(policy.frozen) || !Array.isArray(policy.generated)) throw Error('Invalid protection policy');
const frozen = new Set<string>(policy.frozen);
const generated = new Set<string>(policy.generated);
const repo = realpathSync(directory);
const git = gitFor(repo);
if (git(['rev-parse','--show-toplevel']).toString().trimEnd()!==repo ||
    git(['status','--porcelain','--untracked-files=no']).length) throw Error('Use a clean checkout root');
const revision = git(['rev-parse','--verify','HEAD^{commit}']).toString().trim();
const {items,bindings,ids,hasRegistry} = readLibrary(git,revision);
const files = new Set(items.map(n=>n.path));
for (const path of [...frozen,...generated]) {
  if (!files.has(path) || (frozen.has(path) && generated.has(path))) throw Error('Invalid protected note path');
}
const changes = [];
let count = 0;
for (const {path,noteId,raw,insertAt,key,oid} of items) {
  if (noteId) continue;
  const id = randomUUID();
  if (ids.has(id) || bindings.has(id)) throw Error('UUID collision');
  count++;
  if (frozen.has(path)) {
    if (items.filter(item=>item.oid===oid).length!==1) throw Error('Ambiguous frozen note');
    bindings.set(id,{id,key,blob:oid});
    continue;
  }
  if (generated.has(path)) {
    bindings.set(id,{id,key,generated:true});
    continue;
  }
  bindings.set(id,{id,key});
  changes.push({path,before:raw,after:withIdentity(raw,insertAt,id)});
}
const inline = changes.length;
if (count) {
  const before = hasRegistry ? git(['show',revision+':'+registry]).toString() : undefined;
  changes.push({path:registry,before,after:JSON.stringify([...bindings.values()],null,2)+'\n'});
}
// Preflight every destination, including ignored files, links and Git filter transformations.
function check(path:string,before?:string) {
  const file = join(repo,path);
  const stat = lstatSync(file,{throwIfNoEntry:false});
  if (before===undefined ? stat : !stat?.isFile() || realpathSync(file)!==file || !readFileSync(file).equals(Buffer.from(before))) {
    throw Error('Destination exists or differs from the committed file');
  }
  return {file,mode:stat?.mode ?? 0o600};
}
for (const {path,before} of changes) check(path,before);
if (values.write) {
  for (const {path,before,after} of changes) {
    const target = check(path,before);
    const temp = target.file+'.'+randomUUID()+'.tmp';
    writeFileSync(temp,after,{flag:'wx',mode:target.mode});
    renameSync(temp,target.file);
  }
}
console.log(values.write?'Assigned':'Would assign',count,'IDs across',items.length,'approved notes,',inline,'inline and',count-inline,'external');
