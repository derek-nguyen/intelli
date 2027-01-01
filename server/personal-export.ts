// Offline recovery of legacy Markdown directories. Never invoked by the live worker.
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { digest } from './embedding.ts';
import { checkPath } from './personal-library.ts';

function directory(root:string) {
  if (realpathSync(root)!==resolve(root) || !lstatSync(root).isDirectory()) throw Error('Expected a real directory');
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
