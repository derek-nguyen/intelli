// Offline UUID migration for legacy checkouts. The personal worker and reader never load this module.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {isMap, parseDocument} from 'yaml';

export const registry = 'intelli-note-keys.json';
export type Binding = {id:string; key:string; blob?:string; generated?:true};
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const decoder = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});

export function gitFor(repo:string) {
  return (args:string[], input?:string) => execFileSync('git',['--no-replace-objects','-C',repo,...args],
    {input, maxBuffer:64 * 1024 * 1024});
}

function identity(raw:string) {
  if (raw.includes('\0')) throw Error('Invalid note');
  const opener = /^\uFEFF?---[ \t]*(?:\r\n|\r|\n|$)/.exec(raw);
  if (!opener) return {};
  const rest = raw.slice(opener[0].length);
  const closer = /^---[ \t]*(?:\r\n|\r|\n|$)/m.exec(rest);
  if (!closer) throw Error('Unclosed note header');
  const header = parseDocument(rest.slice(0,closer.index).replace(/\r(?!\n)/g,'\n'));
  if (header.errors.length || header.warnings.length || !isMap(header.contents)) throw Error('Invalid note properties');
  const id = header.get('id');
  if (id === undefined) return {insertAt:opener[0].length};
  if (typeof id !== 'string' || !uuid.test(id)) throw Error('Expected a UUID in note id');
  return {noteId:id.toLowerCase()};
}

function opaqueKey(value:string) {
  return createHash('sha256').update(value).digest('hex').slice(0,24);
}

export function readLibrary(git:ReturnType<typeof gitFor>, revision:string) {
  const entries = decoder.decode(git(['ls-tree','-rz',revision])).split('\0').flatMap(line => {
    const match = /^100(?:644|755) blob ([a-f0-9]+)\t([^\x00-\x1f]+)$/.exec(line);
    if (!match) return [];
    const [,oid,path] = match;
    if (path !== registry && (!/\.md$/i.test(path)
      || !/^(?:(?:areas|wiki|inbox|people|projects|sources|archive|assets)\/|(?:home|index|notion-links|catalog|log|schema)\.md$)/.test(path)
      || path.split('/').some(part => part.startsWith('.')))) return [];
    return [{oid,path}];
  });
  const data = git(['cat-file','--batch'], entries.map(e => e.oid + '\n').join(''));
  let cursor = 0;
  const bindings = new Map<string,Binding>();
  const frozen = new Map<string,string>();
  const generated = new Map<string,string>();
  const reserved = new Set<string>();

  const notes = entries.flatMap(({oid,path}) => {
    const end = data.indexOf(10,cursor);
    const [hash,kind,size] = data.toString('ascii',cursor,end).split(' ');
    if (hash !== oid || kind !== 'blob' || !/^\d+$/.test(size)) throw Error('Unexpected Git object');
    cursor = end + 1 + Number(size);
    if (data[cursor++] !== 10) throw Error('Truncated blob');
    const raw = decoder.decode(data.subarray(end+1,cursor-1));
    if (path === registry) {
      const records:unknown = JSON.parse(raw);
      if (!Array.isArray(records)) throw Error('Invalid key registry');
      for (const record of records) {
        const {id,key,blob,generated:fixed} = record ?? {};
        if (typeof id!=='string' || !uuid.test(id) || id!==id.toLowerCase()
          || typeof key!=='string' || !/^[a-f0-9]{24}$/.test(key)
          || bindings.has(id) || reserved.has(key)) throw Error('Invalid or duplicate key binding');
        if (blob!==undefined) {
          if (fixed!==undefined || typeof blob!=='string' || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(blob)
            || frozen.has(blob)) throw Error('Invalid frozen binding');
          frozen.set(blob,id);
        } else if (fixed!==undefined) {
          if (fixed!==true) throw Error('Invalid generated binding');
          generated.set(key,id);
        }
        bindings.set(id,record);
        reserved.add(key);
      }
      return [];
    }
    return [{oid,path,raw,...identity(raw)}];
  });
  if (!notes.length) throw Error('Empty projection');
  const ids = new Set<string>();
  const keys = new Set<string>();
  const items = notes.map(note=>{
    const pathKey = opaqueKey(note.path);
    // Frozen files can move unchanged. Generated files have a fixed publication path.
    const bound = frozen.get(note.oid) ?? generated.get(pathKey);
    if (bound && note.noteId && note.noteId!==bound) throw Error('Conflicting note UUID');
    const noteId = note.noteId ?? bound;
    if (noteId) {
      if (ids.has(noteId)) throw Error('Duplicate note UUID');
      ids.add(noteId);
    }
    const saved = noteId && bindings.get(noteId)?.key;
    let key = saved || (noteId ? opaqueKey('uuid\0'+noteId) : pathKey);
    // Do not give a replacement the reserved key of an earlier occupant.
    while (!noteId && reserved.has(key)) key = opaqueKey('legacy\0'+key);
    if (keys.has(key) || (!saved && reserved.has(key))) throw Error('Conflicting note key');
    keys.add(key);
    return {...note,noteId,key};
  });
  return {items,bindings,ids,hasRegistry:entries.some(e=>e.path===registry)};
}

export function withIdentity(raw:string, insertAt:number|undefined, id:string) {
  const eol = /\r\n|\r|\n/.exec(raw)?.[0] ?? '\n';
  const field = 'id: '+id+eol;
  const bom = raw.startsWith('\uFEFF') ? 1 : 0;
  const updated = insertAt === undefined
    ? raw.slice(0,bom)+'---'+eol+field+'---'+eol+raw.slice(bom)
    : raw.slice(0,insertAt)+field+raw.slice(insertAt);
  if (identity(updated).noteId!==id) throw Error('Cannot safely insert note ID');
  return updated;
}
