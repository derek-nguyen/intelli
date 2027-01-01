// Operator only. Import an approved reader snapshot once. No path to a Git repository.
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { stringify, parseDocument } from 'yaml';
import { z } from 'zod';
import type pg from 'pg';
import { lock, transaction } from './db.ts';
import { digest } from './embedding.ts';
import { captureRecords, markdown, resolveLinks, type Note } from './markdown.ts';
import { currentSQL } from './vault.ts';
import { grants, required, type Job } from './knowledge.ts';
import { personalSave, personalScope, validatePersonal } from './personal-contract.ts';
import { Problem } from './contracts.ts';

export const scope = [personalScope.owner,personalScope.collection];
const model = 'personal-markdown-v1';
const hex = (size:number) => z.string().regex(new RegExp('^[a-f0-9]{'+size+'}$'));
const source = z.object({
  format:z.literal(3), revision:hex(40),
  notes:z.array(z.object({
    noteId:z.uuid(), key:hex(24), id:hex(64), path:z.string(), title:z.string(),
    updated:z.iso.datetime(), raw:z.string(),
  })).min(1),
});

export function checkPath(path:string) {
  if (!/^(?:(?:areas|wiki|inbox|people|projects|sources|archive|assets)\/.+\.md|(?:home|index|notion-links|catalog|log|schema)\.md)$/i.test(path)
    || /[\\\x00-\x1f]/.test(path) || path.split('/').some(p=>!p || p.startsWith('.')))
    throw Error('Unexpected library path');
}

export function checkNotes(notes:Note[]) {
  const paths = new Set<string>();
  const keys = new Set<string>();
  const ids = new Set<string>();
  const downloads = new Set<string>();
  for (const n of notes) {
    checkPath(n.path);
    const meta = n.document.library;
    if (!meta || ids.has(n.id) || paths.has(n.path) || keys.has(meta.key) || downloads.has(meta.downloadId))
      throw Error('Ambiguous library identity');
    ids.add(n.id);
    paths.add(n.path);
    keys.add(meta.key);
    downloads.add(meta.downloadId);
  }
  if (!notes.length) throw Error('Empty library');
  captureRecords(notes);
}

export function prepareImport(input:unknown) {
  const snapshot = source.parse(input);
  const notes:Note[] = snapshot.notes.map(row=>{
    const document = markdown(row.path,row.raw);
    if (document.bodyStart) {
      const header = parseDocument(row.raw.slice(0,document.bodyStart).replace(/^\uFEFF?---[ \t]*\r?\n/,'')
        .replace(/---[ \t]*(?:\r?\n)?$/,''));
      const declared = header.get('id');
      if (declared!==undefined && String(declared).toLowerCase()!==row.noteId)
        throw Error('Inconsistent declared identity');
    }
    document.title = row.title;
    document.library = {key:row.key,downloadId:row.id};
    return {id:row.noteId,path:row.path,revision:snapshot.revision,version:1,recorded:row.updated,document};
  });
  checkNotes(notes);
  resolveLinks(notes,new Set(notes.map(n=>n.path)));
  return {revision:snapshot.revision,notes};
}

async function append(db:pg.PoolClient,n:Note) {
  await db.query('INSERT INTO kb_revisions VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
    [...scope,n.id,n.version,n.revision,n.path,n.recorded,n.document]);
  await db.query(
    'INSERT INTO kb_current(owner,collection,id,version,links) VALUES ($1,$2,$3,$4,$5) '+
    'ON CONFLICT(owner,collection,id) DO UPDATE SET version=excluded.version,links=excluded.links',
    [...scope,n.id,n.version,JSON.stringify(n.document.links)]);
}

export async function importPersonal(pool:pg.Pool, input:unknown) {
  const {revision,notes} = prepareImport(input);
  return transaction(pool, async db=>{
    await lock(db,personalScope.owner);
    if ((await db.query(`SELECT 1 FROM kb_collections UNION ALL SELECT 1 FROM intelli_records
      UNION ALL SELECT 1 FROM kb_grants UNION ALL SELECT 1 FROM kb_requests
      UNION ALL SELECT 1 FROM kb_revisions UNION ALL SELECT 1 FROM intelli_events LIMIT 1`)).rowCount)
      throw Error('Import requires an empty, dedicated database');
    await db.query('INSERT INTO kb_collections VALUES ($1,$2,$3,$4,$5,0,now(),false)',
      [...scope,randomUUID(),revision,model]);
    for (const n of notes) await append(db,n);
    return {revision,count:notes.length};
  });
}

function changes(notes:Note[],job:Job,revision:string) {
  const save = personalSave.parse(job.payload);
  validatePersonal(notes,save);
  const updated = new Set<string>();
  const recorded = new Date().toISOString();
  for (const e of save.edits) {
    let note:Note;
    if (e.op==='capture') {
      const id = randomUUID();
      const path = 'inbox/'+id+'.md';
      const header = stringify({id,title:e.title,type:'capture','Capture ID':e.captureId,
        source:e.source,date:e.date,captured:recorded});
      const raw = '---\n'+header+'---\n'+e.text;
      note = {id,version:1,revision,path,recorded,document:markdown(path,raw)};
      notes.push(note);
    } else {
      note = notes.find(n=>n.id===e.id)!;
      const d = note.document;
      const pos = d.raw.indexOf(e.before,d.bodyStart);
      const raw = d.raw.slice(0,pos)+e.after+d.raw.slice(pos+e.before.length);
      const next = markdown(note.path,raw);
      if (next.bodyStart!==d.bodyStart) throw new Problem('invalid_input');
      next.library = d.library;
      // A body correction must not replace a reader title with a filename.
      next.title = d.title;
      if (!next.bodyStart && /^# (.+)$/m.exec(d.raw)?.[1]===d.title)
        next.title = /^# (.+)$/m.exec(raw)?.[1] ?? d.title;
      Object.assign(note,{document:next,version:note.version+1,revision,recorded});
    }
    note.document.library = {
      key:note.document.library?.key ?? digest('uuid\0'+note.id).slice(0,24),
      downloadId:digest(note.path+'\0'+note.document.raw),
    };
    updated.add(note.id);
  }
  checkNotes(notes);
  return updated;
}

export type Authorize = (job:Job)=>boolean;
async function allowed(db:pg.PoolClient,job:Job,authorize:Authorize) {
  if (!authorize(job)) return false;
  const g = await grants(db,job);
  return !!g.read && job.payload.edits.every(e=>!!g[e.op]) && isDeepStrictEqual(required(g,job.payload),job.grants);
}

// A request is consumed once. The editor, current links and receipt advance together.
export async function processNext(pool:pg.Pool,authorize:Authorize) {
  return transaction(pool,async db=>{
    await lock(db,personalScope.owner);
    const job = (await db.query<Job>(
      `SELECT * FROM kb_requests r WHERE owner=$1 AND collection=$2
       AND NOT EXISTS (SELECT 1 FROM kb_journal WHERE job=r.id) ORDER BY created,id LIMIT 1 FOR UPDATE`,scope)).rows[0];
    if (!job) return false;
    const record = (status:string,fields:object={})=>db.query('INSERT INTO kb_journal(job,event) VALUES ($1,$2)',
      [job.id,{status,stage:'database',branch:'personal',...fields}]);
    if (!personalSave.safeParse(job.payload).success) { await record('rejected'); return true; }
    if (!await allowed(db,job,authorize)) { await record('revoked'); return true; }
    const {rows:notes} = await db.query<Note>(currentSQL,scope);
    const previous = new Map(notes.map(n=>[n.id,structuredClone(n.document.links)]));
    const revision = digest(job.id+'\0'+job.base).slice(0,40);
    let changed;
    try {
      changed = changes(notes,job,revision);
    } catch (error) {
      await record(error instanceof Problem && error.code==='version_conflict'?'conflict':'rejected');
      return true;
    }
    for (const n of notes) for (const l of n.document.links) {
      delete l.id;
      delete l.revision;
      delete l.asset;
    }
    resolveLinks(notes,new Set(notes.map(n=>n.path)));
    await db.query('SAVEPOINT personal_write');
    for (const n of notes) {
      if (changed.has(n.id)) await append(db,n);
      else if (!isDeepStrictEqual(n.document.links,previous.get(n.id)))
        await db.query('UPDATE kb_current SET links=$4 WHERE owner=$1 AND collection=$2 AND id=$3',
          [...scope,n.id,JSON.stringify(n.document.links)]);
    }
    const result = await db.query(
      'UPDATE kb_collections SET generation=$3,revision=$4,checked_at=now(),stale=false WHERE owner=$1 AND collection=$2 AND model=$5',
      [...scope,randomUUID(),revision,model]);
    if (result.rowCount!==1) throw Error('Unexpected database');
    // A concurrent revocation either commits before this read or waits for the receipt.
    await db.query('SELECT grant_id FROM kb_grants WHERE owner=$1 AND collection=$2 AND client=$3 FOR SHARE',
      [...scope,job.client]);
    if (!await allowed(db,job,authorize)) {
      await db.query('ROLLBACK TO SAVEPOINT personal_write');
      await record('revoked');
    } else {
      await record('verified',{candidate:revision,revision,ids:[...changed]});
    }
    return true;
  });
}

export async function heartbeat(pool:pg.Pool) {
  const {rows} = await pool.query(
    "UPDATE kb_collections SET checked_at=now() WHERE owner=$1 AND collection=$2 AND model=$3 AND NOT stale RETURNING revision",
    [...scope,model]);
  if (!rows.length) throw Error('No active personal collection');
  return rows[0].revision as string;
}
