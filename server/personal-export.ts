import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync,
  rmSync, symlinkSync, writeFileSync, chmodSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { transaction } from './db.ts';
import { digest } from './embedding.ts';
import type { Note } from './markdown.ts';
import { currentSQL } from './vault.ts';
import { checkNotes, checkPath, scope } from './personal-library.ts';

function directory(root:string) {
  if (realpathSync(root)!==resolve(root) || !lstatSync(root).isDirectory()) throw Error('Expected a real directory');
}

// Only complete generations are visible. The reader has no access to the private export root.
export async function projectPersonal(pool:pg.Pool,view:string,exports:string) {
  directory(view);
  directory(exports);
  if (lstatSync(exports).mode & 0o077 || resolve(view)===resolve(exports))
    throw Error('Use a separate private export root');
  const {revision,notes} = await transaction(pool,async db=>{
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    const revision:string = (await db.query(
      'SELECT revision FROM kb_collections WHERE owner=$1 AND collection=$2 AND NOT stale',scope)).rows[0]?.revision;
    if (!revision || !/^[0-9a-f]{40}$/.test(revision)) throw Error('Missing collection');
    const {rows} = await db.query<Note>(currentSQL+' ORDER BY r.path',scope);
    checkNotes(rows);
    return {revision,notes:rows.map(n=>({noteId:n.id,id:n.document.library!.downloadId,
      key:n.document.library!.key,title:n.document.title,path:n.path,raw:n.document.raw,
      updated:new Date(n.recorded).toISOString()}))};
  });
  const target = join(exports,revision);
  const manifest = JSON.stringify({format:3,revision,notes:notes.map(({raw,...meta})=>({...meta,sha256:digest(raw)}))});
  if (!existsSync(target)) {
    const stage = mkdtempSync(join(exports,'.export-'));
    try {
      for (const n of notes) {
        const file = join(stage,n.path);
        mkdirSync(dirname(file),{recursive:true,mode:0o700});
        writeFileSync(file,n.raw,{flag:'wx',mode:0o600});
      }
      writeFileSync(join(stage,'manifest.json'),manifest,{flag:'wx',mode:0o600});
      renameSync(stage,target);
    } finally {
      rmSync(stage,{force:true,recursive:true});
    }
  }
  directory(target);
  if (readFileSync(join(target,'manifest.json'),'utf8')!==manifest) throw Error('Export metadata mismatch');
  for (const n of notes) {
    const file = join(target,n.path);
    if (realpathSync(file)!==resolve(file) || !readFileSync(file).equals(Buffer.from(n.raw)))
      throw Error('Export content mismatch');
  }
  const next = join(view,'.library-'+randomUUID());
  const pointer = join(exports,'.current-'+randomUUID());
  try {
    writeFileSync(next,JSON.stringify({format:3,personal:true,revision,notes}),{flag:'wx',mode:0o600});
    chmodSync(next,0o444);
    symlinkSync(revision,pointer);
    renameSync(pointer,join(exports,'current'));
    renameSync(next,join(view,'library.json'));
  } finally {
    rmSync(next,{force:true});
    rmSync(pointer,{force:true});
  }
  return {revision,count:notes.length};
}

// Restore the current Markdown and stable identities. Full history lives in database backups.
export function readExport(root:string) {
  directory(root);
  const read = (path:string) => {
    const file = join(root,path);
    if (realpathSync(file)!==resolve(file) || !lstatSync(file).isFile()) throw Error('Unsafe export entry');
    return readFileSync(file,'utf8');
  };
  const manifest = JSON.parse(read('manifest.json'));
  const notes = manifest.notes.map(({sha256,...meta}:{sha256:string;path:string})=>{
    checkPath(meta.path);
    const raw=read(meta.path);
    if (digest(raw)!==sha256) throw Error('Export checksum mismatch');
    return {...meta,raw};
  });
  return {format:manifest.format,revision:manifest.revision,notes};
}
