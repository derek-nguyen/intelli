import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { isolated } from './postgres.ts';
import { wire } from './reviewed/wire.ts';
import { remote, verifyPersonalRole } from '../server/remote.ts';
import { importPersonal, processNext, prepareImport } from '../server/personal-library.ts';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import { promisify } from 'node:util';
import { projectPersonal, readExport } from '../server/personal-export.ts';
import { migrate } from '../server/db.ts';

const id = randomUUID();
const source = {format:3,revision:'1'.repeat(40),notes:[
  {noteId:id,key:'1'.repeat(24),id:'2'.repeat(64),path:'wiki/start.md',title:'Start',
    raw:'---\r\nid: '+id+'\r\ntitle: Start\r\n---\r\nOnce only.\r\n',updated:'2026-01-01T00:00:00.000Z'},
  {noteId:randomUUID(),key:'2'.repeat(24),id:'3'.repeat(64),path:'sources/fixed.md',title:'Fixed',
    raw:'# Fixed\n\n[[wiki/start]]',updated:'2026-01-02T00:00:00.000Z'},
]};
const client = {id:'composio-personal',token:'a'.repeat(64),expiresAt:'2099-01-01T00:00:00Z'};
const binding = ()=>({clients:[client],owner:'studio',enabled:true,audience:'intelli-mcp'});
const auth = 'Bearer '+client.token;
const capture = {hold:false,reason:'Record thought',expectedVersion:0,requestId:'first',
  edits:[{op:'capture',expectedVersion:0,captureId:'cross-session',title:'Forecast',text:'A bright ultramarine kite. [[wiki/start]]'}]};
const root = mkdtempSync(join(tmpdir(),'intelli-personal-'));
const view = join(root,'view'), dest = join(root,'exports');
mkdirSync(view);
mkdirSync(dest,{mode:0o700});
const snapshot = ()=>JSON.parse(readFileSync(join(view,'library.json'),'utf8'));

await isolated(async studio=>{
  const {host,port,password,user} = studio.options;
  await studio.query('CREATE DATABASE intelli_personal');
  const db = {host,port,password,user,database:'intelli_personal'};
  const pool = new pg.Pool(db);
  const reader = new pg.Pool({...db,user:'intelli_personal_read'});
  const writer = new pg.Pool({...db,user:'intelli_personal_append'});
  let personal = true;
  const grant = ()=>({clientId:client.id,knowledge:'personal',...(personal?{personal:true}:{})});
  const server = await wire(remote(studio,studio,binding,grant,true,{reader,writer}));
  const session = async ()=>{
    const c = await server.client(auth);
    return { close:()=>c.close(), async call(name:string,args:Record<string,unknown>,error?:string) {
      const result = await c.callTool({name,arguments:args});
      const value = result.structuredContent as Record<string,unknown>;
      assert.equal(value.code,error,JSON.stringify(value));
      return value;
    }};
  };
  try {
    await migrate(pool);
    await assert.rejects(importPersonal(studio,source));
    for (const bad of [{noteId:undefined},{noteId:randomUUID()},{path:'wiki/../../bad.md'},{key:'2'.repeat(24)}])
      assert.throws(()=>prepareImport({...source,notes:[{...source.notes[0],...bad},source.notes[1]]}));
    await importPersonal(pool,source);
    await assert.rejects(importPersonal(pool,source));
    await pool.query(readFileSync('deploy/personal/roles.sql','utf8'));
    for (const name of ['intelli_personal_read','intelli_personal_append']) {
      await pool.query("ALTER ROLE "+name+" LOGIN PASSWORD '"+password+"'");
    }
    await verifyPersonalRole(reader,false);
    await verifyPersonalRole(writer,true);
    await assert.rejects(verifyPersonalRole(reader,true));
    await assert.rejects(writer.query('DELETE FROM kb_current'));
    await assert.rejects(reader.query('SELECT * FROM intelli_records'));
    await projectPersonal(pool,view,dest);
    const initial=snapshot();
    assert.equal(initial.format,3);
    assert.equal(initial.personal,true);
    assert.deepEqual(initial.notes.find((n:{noteId:string})=>n.noteId===id),source.notes[0]);
    assert.equal(readFileSync(join(dest,'current/wiki/start.md'),'utf8'),source.notes[0].raw);
    await pool.query("INSERT INTO kb_grants(owner,collection,client,capability,expires_at) SELECT 'personal','personal',$1,x,now()+interval '1 hour' FROM unnest('{read,capture,revise}'::text[]) x",[client.id]);
    const headers = {authorization:auth,'content-type':'application/json'};
    assert.equal((await server.raw('/api/v1/notes?query=Once')).status,401);
    assert.equal((await (await server.raw('/api/v1/capabilities',{headers})).json()).personal,true);
    personal=false;
    assert.equal((await server.raw('/api/v1/notes/'+id,{headers})).status,403);
    personal=true;
    const first = await session();
    const current=await first.call('get_note',{id});
    assert.equal(current.markdown,source.notes[0].raw);
    await first.call('save_notes',{...capture,hold:true},'invalid_input');
    const receipt=await first.call('save_notes',capture);
    assert.equal(receipt.status,'queued');
    await first.close();
    assert.equal(await processNext(pool,()=>true),true);
    await projectPersonal(pool,view,dest);
    const second=await session();
    const change=await second.call('get_note_change',{id:receipt.id});
    assert.equal(change.status,'verified');
    const noteId=(change.history as {ids:string[]}[])[0].ids[0];
    assert.equal((await second.call('save_notes',capture)).id,receipt.id);
    const found=await second.call('search_notes',{query:'ultramarine'});
    assert.equal((found.items as {id:string}[])[0].id,noteId);
    const created=await second.call('get_note',{id:noteId});
    assert.match(String(created.markdown),/bright ultramarine/);
    const saved=snapshot().notes.find((n:{noteId:string})=>n.noteId===noteId);
    assert.equal(saved.raw,created.markdown);
    assert.equal(readFileSync(join(dest,'current',saved.path),'utf8'),created.markdown);
    const edit={op:'revise',expectedVersion:1,id:noteId,revision:created.revision,before:'ultramarine',after:'purple'};
    const save={hold:false,requestId:'change',expectedVersion:1,reason:'Correction',edits:[edit]};
    const post = (body:object)=>server.raw('/api/v1/actions/save_notes',{method:'POST',headers,body:JSON.stringify(body)});
    const accepted=await post(save);
    assert.equal(accepted.status,200);
    const competing=await second.call('save_notes',{...save,requestId:'other'});
    await processNext(pool,()=>true);
    await processNext(pool,()=>true);
    assert.equal((await second.call('get_note_change',{id:competing.id})).status,'conflict');
    assert.equal((await post({...save,requestId:'stale'})).status,409);
    const updated=await second.call('get_note',{id:noteId});
    assert.equal(updated.version,2);
    assert.match(String(updated.markdown),/bright purple/);
    assert.equal((await second.call('get_note',{id:noteId,revision:created.revision})).markdown,created.markdown);
    const beforeFailure=snapshot();
    const broken=join(root,'not-dir');
    writeFileSync(broken,'');
    await assert.rejects(projectPersonal(pool,view,broken));
    assert.deepEqual(snapshot(),beforeFailure);
    await projectPersonal(pool,view,dest);
    assert.equal(readFileSync(join(dest,'current',saved.path),'utf8'),updated.markdown);
    assert.equal(snapshot().notes.find((n:{noteId:string})=>n.noteId===noteId).key,saved.key);
    const exported = readExport(join(dest,snapshot().revision));
    assert.deepEqual(exported.notes,snapshot().notes);
    const file=join(dest,'current',saved.path);
    writeFileSync(file,'damage');
    assert.throws(()=>readExport(join(dest,snapshot().revision)));
    writeFileSync(file,updated.markdown as string);
    await studio.query('CREATE DATABASE restored');
    const restored = new pg.Pool({...db,database:'restored'});
    try {
      await migrate(restored);
      await importPersonal(restored,exported);
      assert.equal((await restored.query("SELECT document->>'raw' AS raw FROM kb_revisions WHERE id=$1",[noteId])).rows[0].raw,updated.markdown);
    } finally { await restored.end(); }
    const backlinks=await second.call('get_note',{id,view:'links'});
    assert.equal((backlinks.backlinks as unknown[]).length,2);
    if (process.env.INTELLI_HORIZON_TEST_DIR && process.env.INTELLI_HORIZON_PYTHON) {
      const authPath=join(root,'binding'), grantPath=join(root,'grant');
      writeFileSync(authPath,JSON.stringify(binding()));
      writeFileSync(grantPath,JSON.stringify(grant()));
      const worker=spawn(process.execPath,['scripts/personal-knowledge.ts','run',view,dest],{
        env:{...process.env,INTELLI_REMOTE_FILE:authPath,INTELLI_GRANTS_FILE:grantPath,
          INTELLI_PERSONAL_OPERATOR_URL:`postgresql://${user}:${password}@${host}:${port}/intelli_personal`},
      });
      try {
        await promisify(execFile)(process.env.INTELLI_HORIZON_PYTHON,['-m','unittest','test_personal'],{
          cwd:process.env.INTELLI_HORIZON_TEST_DIR,timeout:30000,
          env:{...process.env,INTELLI_PERSONAL_LAB_SOCKET:server.socketPath},
        });
        assert.equal((await pool.query('SELECT count(*) FROM kb_current WHERE version=2')).rows[0].count,'2');
        console.log('Horizon FastMCP to the private API passed');
        for (let i=0;i<100 && !JSON.stringify(snapshot()).includes('Amethyst parasol');i++) await wait(50);
        const published=snapshot().notes.find((n:{title:string})=>n.title==='Gateway');
        assert.match(published.raw,/Amethyst parasol/);
        assert.equal(readFileSync(join(dest,'current',published.path),'utf8'),published.raw);
      } finally {
        if (worker.exitCode===null) {
          const exit=once(worker,'exit');
          worker.kill();
          await exit;
        }
      }
    }
    const count=(await pool.query('SELECT count(*) FROM kb_current')).rows[0].count;
    const withdrawn=await second.call('save_notes',{...capture,requestId:'withdrawn',edits:[{...capture.edits[0],captureId:'withdrawn'}]});
    let checks=0;
    await processNext(pool,()=>++checks===1);
    assert.equal((await second.call('get_note_change',{id:withdrawn.id})).status,'revoked');
    const pending=await second.call('save_notes',{...capture,requestId:'pending',edits:[{...capture.edits[0],captureId:'pending'}]});
    await pool.query('DELETE FROM kb_grants');
    await processNext(pool,()=>true);
    await second.call('get_note',{id:noteId},'forbidden');
    assert.equal((await pool.query("SELECT event->>'status' AS status FROM kb_journal WHERE job=$1",[pending.id])).rows[0].status,'revoked');
    assert.equal((await pool.query('SELECT count(*) FROM kb_current')).rows[0].count,count);
    await second.close();
    console.log('Independent personal MCP sessions, API, version conflicts, links, permissions and export passed');
  } finally {
    await server.close();
    await reader.end();
    await writer.end();
    await pool.end();
    rmSync(root,{recursive:true,force:true});
  }
});
