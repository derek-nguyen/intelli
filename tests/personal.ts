import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { encryptedCopy, isolated } from './postgres.ts';
import { wire } from './reviewed/wire.ts';
import { remote, verifyPersonalRole } from '../server/remote.ts';
import { importPersonal, processNext, prepareImport } from '../server/personal-library.ts';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import { promisify } from 'node:util';
import { databaseReader, verifyWebRole } from '../server/library-database.ts';
import { buildIndex, prepareIndex } from '../server/passage-index.ts';
import { knowledge } from '../server/knowledge.ts';
import { digest } from '../server/embedding.ts';
import { readExport } from '../server/personal-export.ts';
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
// Exercise the two production entry points over private sockets, including
// a revision change and a stale collection after the index is already warm.
async function exerciseOwnerRoute(url:string,pool:pg.Pool,revise:()=>Promise<void>) {
  const root=mkdtempSync(join(tmpdir(),'intelli-sockets-'));
  const api=join(root,'api.sock'), proxy=join(root,'http.sock'), owner=join(root,'owner');
  const host='reader.test:8452', login='owner@example.test';
  writeFileSync(owner,login);
  const children=[
    spawn(process.execPath,['server/library-database.ts',api],{env:{INTELLI_WEB_DATABASE_URL:url},stdio:'inherit'}),
    spawn(process.execPath,['server/library.ts',proxy,api,root,owner,host],{stdio:'inherit'}),
  ];
  function get(path:string,identity=login) {
    return new Promise<{status:number;body:string}>((resolve,reject)=>{
      request({socketPath:proxy,path:'/knowledge'+path,headers:{
        'x-forwarded-host':host,'x-forwarded-proto':'https','tailscale-user-login':identity,
      }},res=>{
        let body='';
        res.setEncoding('utf8').on('data',s=>body+=s).on('end',()=>resolve({status:res.statusCode!,body}));
      }).on('error',reject).end();
    });
  }
  try {
    for (let i=0;i<150 && !(existsSync(api) && existsSync(proxy));i++) await wait(50);
    assert.equal((await get('/list','wrong@example.test')).status,403);
    assert.equal((await get('/download/'+source.notes[0].id)).body,source.notes[0].raw);
    const before=JSON.parse((await get('/list')).body);
    await revise();
    const after=JSON.parse((await get('/list?q=ultramarine')).body);
    assert.notEqual(after.revision,before.revision);
    assert.equal(after.total,1);
    const result=JSON.parse((await get('/note/'+after.items[0].noteId)).body);
    assert.equal(result.revision,after.revision);
    assert.equal((await get('/download/'+result.note.id)).body,result.note.raw);
    await pool.query('UPDATE kb_collections SET stale=true');
    for (const path of ['/list','/note/'+id,'/download/'+source.notes[0].id]) {
      assert.deepEqual(await get(path),{status:503,body:'Library unavailable'});
    }
    await pool.query('UPDATE kb_collections SET stale=false');
    assert.equal((await get('/list')).status,200);
    assert.deepEqual(readdirSync(root).sort(),['api.sock','http.sock','owner']);
  } finally {
    for (const child of children) if (child.exitCode===null && !child.signalCode) {
      const exit=once(child,'exit');
      child.kill();
      await exit;
    }
    rmSync(root,{recursive:true,force:true});
  }
}

await isolated(async (studio,_connect,container)=>{
  const {host,port,password,user} = studio.options;
  await studio.query('CREATE DATABASE intelli_personal');
  const db = {host,port,password,user,database:'intelli_personal'};
  const pool = new pg.Pool(db);
  const reader = new pg.Pool({...db,user:'intelli_personal_read'});
  const writer = new pg.Pool({...db,user:'intelli_personal_append'});
  const web=new pg.Pool({...db,user:'intelli_personal_web'});
  const read=databaseReader(web);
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
    await pool.query(readFileSync('deploy/knowledge/roles.sql','utf8'));
    await pool.query(readFileSync('deploy/knowledge/reader.sql','utf8'));
    for (const name of ['intelli_personal_read','intelli_personal_append','intelli_personal_web']) {
      await pool.query("ALTER ROLE "+name+" LOGIN PASSWORD '"+password+"'");
    }
    await verifyPersonalRole(reader,false);
    await verifyPersonalRole(writer,true);
    await assert.rejects(verifyPersonalRole(reader,true));
    await assert.rejects(writer.query('DELETE FROM kb_current'));
    await assert.rejects(reader.query('SELECT * FROM intelli_records'));
    await verifyWebRole(web);
    await pool.query('GRANT SELECT ON kb_requests TO intelli_personal_web');
    await assert.rejects(verifyWebRole(web));
    await pool.query('REVOKE SELECT ON kb_requests FROM intelli_personal_web');
    await assert.rejects(verifyWebRole(reader));
    await assert.rejects(verifyWebRole(pool));
    for (const table of ['kb_revisions','kb_grants','kb_requests','kb_journal','kb_current'])
      await assert.rejects(web.query('SELECT * FROM '+table),{code:'42501'});
    await assert.rejects(web.query('DELETE FROM personal_web.collection'),{code:'42501'});
    const initial=await read();
    assert.equal(initial.revision,source.revision);
    assert.deepEqual(initial.byId.get(id),source.notes[0]);
    assert.equal(await read(),initial);
    // Simulate an inconsistent revision and ensure cached data cannot mask it.
    await pool.query("UPDATE kb_collections SET revision=repeat('f',40)");
    await pool.query("ALTER VIEW personal_web.notes RENAME TO saved_notes");
    try {
      await assert.rejects(read(),{code:'42P01'});
    } finally {
      await pool.query('ALTER VIEW personal_web.saved_notes RENAME TO notes');
      await pool.query('UPDATE kb_collections SET revision=$1',[source.revision]);
    }
    await pool.query('UPDATE kb_collections SET stale=true');
    await assert.rejects(read(),/No active/);
    await pool.query('UPDATE kb_collections SET stale=false');
    await pool.query("INSERT INTO kb_grants(owner,collection,client,capability,expires_at) SELECT 'personal','personal',$1,x,now()+interval '1 hour' FROM unnest('{read,capture,revise}'::text[]) x",[client.id]);
    const headers = {authorization:auth,'content-type':'application/json'};
    assert.equal((await server.raw('/api/v1/notes?query=Once')).status,401);
    assert.equal((await (await server.raw('/api/v1/capabilities',{headers})).json()).personal,true);
    personal=false;
    assert.equal((await server.raw('/api/v1/notes/'+id,{headers})).status,403);
    personal=true;
    const principal = () => ({owner:'studio',client:{...client,personal:true as const,knowledge:'personal'}});
    const encoded:string[] = [];
    const model = {version:'synthetic',dimensions:2,async encode(text:string) {
      encoded.push(text);
      return /kite|toy/i.test(text) ? [1,0] : [0,1];
    }};
    const search = (encoder=model) => knowledge(reader,null,principal,'search_notes',
      {query:'flying toy',pattern:'Once'},encoder);
    const beforeIndex=await search();
    assert.equal(beforeIndex.status,'degraded');
    assert.deepEqual(beforeIndex.branches,{semantic:'model_or_index_unavailable',regex:'ok'});
    assert.ok(!('index' in beforeIndex));
    await assert.rejects(prepareIndex(studio));
    await prepareIndex(pool);
    await prepareIndex(pool);
    assert.equal((await search()).status,'degraded');
    await buildIndex(pool,{...model,async encode(){return [Number.NaN,0];}});
    const checkpoint=async ()=>(await pool.query('SELECT semantic_index FROM kb_collections')).rows[0].semantic_index;
    assert.equal((await checkpoint()).reason,'encoding_failed');
    assert.equal((await search()).status,'degraded');
    await buildIndex(pool,model);
    assert.equal((await search()).status,'complete');
    encoded.length=0;
    await buildIndex(pool,model);
    assert.deepEqual(encoded,[]);
    const first = await session();
    const current=await first.call('get_note',{id});
    assert.equal(current.markdown,source.notes[0].raw);
    await first.call('save_notes',{...capture,hold:true},'invalid_input');
    const receipt=await first.call('save_notes',capture);
    assert.equal(receipt.status,'queued');
    await first.close();
    const url=`postgresql://intelli_personal_web:${password}@${host}:${port}/intelli_personal`;
    await exerciseOwnerRoute(url,pool,async ()=>{
      assert.equal(await processNext(pool,()=>true),true);
    });
    const second=await session();
    const change=await second.call('get_note_change',{id:receipt.id});
    assert.equal(change.status,'verified');
    const noteId=(change.history as {ids:string[]}[])[0].ids[0];
    assert.equal((await second.call('save_notes',capture)).id,receipt.id);
    const found=await second.call('search_notes',{query:'ultramarine'});
    assert.equal((found.items as {id:string}[])[0].id,noteId);
    assert.equal((await search()).status,'degraded');
    await buildIndex(pool,model);
    assert.equal(encoded.length,1);
    const mixed = await search();
    assert.equal(mixed.status,'complete');
    assert.deepEqual((mixed.items as {id:string;matchedBy:string[]}[]).map(i=>[i.id,i.matchedBy]).sort(),
      [[id,['regex']],[noteId,['semantic']]].sort());
    assert.equal((await search({...model,version:'new'})).status,'degraded');
    const broken = await search({...model,async encode(){throw Error('private');}});
    assert.deepEqual(broken.branches,{semantic:'model_or_index_unavailable',regex:'ok'});
    assert.doesNotMatch(JSON.stringify(broken),/private/);
    await pool.query("UPDATE kb_vectors SET vector=ARRAY[0::real] WHERE fingerprint LIKE $1",['%'+digest(encoded[0])]);
    assert.equal((await search()).status,'degraded');
    const created=await second.call('get_note',{id:noteId});
    assert.match(String(created.markdown),/bright ultramarine/);
    const saved=(await read()).byId.get(noteId)!;
    assert.equal(saved.raw,created.markdown);
    assert.equal((await read()).revision,created.revision);
    const edit={op:'revise',expectedVersion:1,id:noteId,revision:created.revision,before:'ultramarine',after:'purple'};
    const save={hold:false,requestId:'change',expectedVersion:1,reason:'Correction',edits:[edit]};
    const post = (body:object)=>server.raw('/api/v1/actions/save_notes',{method:'POST',headers,body:JSON.stringify(body)});
    const accepted=await post(save);
    assert.equal(accepted.status,200);
    const competing=await second.call('save_notes',{...save,requestId:'other'});
    // A concurrent edit invalidates an in-flight repair before it can publish.
    const superseded=await buildIndex(pool,{...model,async encode(text) {
      assert.equal(await processNext(pool,()=>true),true);
      return model.encode(text);
    }});
    assert.equal(superseded,undefined);
    assert.equal((await search()).status,'degraded');
    encoded.length=0;
    await buildIndex(pool,model);
    assert.equal(encoded.length,1);
    assert.match(encoded[0],/purple/);
    const ready=await search();
    assert.equal(ready.status,'complete');
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM kb_vectors')).rows[0].n,
      (await checkpoint()).total);
    await processNext(pool,()=>true);
    assert.equal((await second.call('get_note_change',{id:competing.id})).status,'conflict');
    assert.equal((await post({...save,requestId:'stale'})).status,409);
    const updated=await second.call('get_note',{id:noteId});
    assert.equal(updated.version,2);
    assert.match(String(updated.markdown),/bright purple/);
    assert.equal((await second.call('get_note',{id:noteId,revision:created.revision})).markdown,created.markdown);
    const latest=await read();
    assert.equal(latest.byId.get(noteId)?.raw,updated.markdown);
    assert.equal(latest.byId.get(noteId)?.key,saved.key);
    assert.equal(latest.byId.has(saved.id),false);
    assert.deepEqual(readdirSync(root),[]);

    // An old portable copy remains recoverable, but there is no automatic writer.
    const legacy=join(root,'legacy');
    mkdirSync(legacy);
    const manifest=source.notes.map(({raw,...meta})=>{
      mkdirSync(join(legacy,meta.path.split('/')[0]));
      writeFileSync(join(legacy,meta.path),raw);
      return {...meta,sha256:digest(raw)};
    });
    writeFileSync(join(legacy,'manifest.json'),JSON.stringify({...source,notes:manifest}));
    assert.deepEqual(prepareImport(readExport(legacy)),prepareImport(source));
    writeFileSync(join(legacy,source.notes[0].path),'damage');
    assert.throws(()=>readExport(legacy));

    // Exercise full database recovery, including earlier versions and receipts.
    const dump=execFileSync('docker',['exec',container,'pg_dump','-Fc','-U','postgres','intelli_personal']);
    await studio.query('CREATE DATABASE restored');
    execFileSync('docker',['exec','-i',container,'pg_restore','-U','postgres','-e','-d','restored'],{input:encryptedCopy(dump)});
    const restored=new pg.Pool({...db,database:'restored'});
    try {
      for (const table of ['kb_collections','kb_revisions','kb_current','kb_grants','kb_requests','kb_journal','kb_vectors']) {
        const sql='SELECT to_jsonb(t) FROM '+table+' t ORDER BY 1';
        assert.deepEqual((await restored.query(sql)).rows,(await pool.query(sql)).rows);
      }
    } finally { await restored.end(); }
    const backlinks=await second.call('get_note',{id,view:'links'});
    assert.equal((backlinks.backlinks as unknown[]).length,2);
    {
      const authPath=join(root,'binding'), grantPath=join(root,'grant');
      writeFileSync(authPath,JSON.stringify(binding()));
      writeFileSync(grantPath,JSON.stringify(grant()));
      const worker=spawn(process.execPath,['scripts/personal-knowledge.ts','run'],{
        env:{...process.env,INTELLI_REMOTE_FILE:authPath,INTELLI_GRANTS_FILE:grantPath,
          INTELLI_PERSONAL_OPERATOR_URL:`postgresql://${user}:${password}@${host}:${port}/intelli_personal`},
      });
      try {
        const automatic=await second.call('save_notes',{...capture,requestId:'automatic',edits:[
          {...capture.edits[0],captureId:'worker',title:'Worker check',text:'Direct worker integration.'}]});
        for (let i=0;i<100 && !(await read()).index.some(n=>n.item.title==='Worker check');i++) await wait(50);
        assert.equal((await second.call('get_note_change',{id:automatic.id})).status,'verified');
        assert.ok((await read()).index.some(n=>n.item.title==='Worker check'));
        if (process.env.INTELLI_KB_MODEL) {
          for (let i=0;i<50;i++) {
            const result=await second.call('search_notes',{query:'a violet kite',pattern:'Direct worker'});
            if (result.status==='complete') {
              assert.ok(!('index' in result));
              assert.deepEqual(result.branches,{semantic:'ok',regex:'ok'});
              const hits=result.items as {matchedBy:string[];id:string}[];
              assert.ok(hits.some(hit=>hit.id===noteId && hit.matchedBy.includes('semantic')));
              assert.ok(hits.some(hit=>hit.matchedBy.includes('regex')));
              const plain=await second.call('search_notes',{query:'bright purple kite'});
              assert.equal(plain.status,'complete');
              assert.deepEqual(plain.branches,{semantic:'ok',regex:'ok'});
              assert.ok(!('index' in plain));
              assert.ok((plain.items as typeof hits).some(hit=>hit.id===noteId &&
                hit.matchedBy.includes('semantic') && hit.matchedBy.includes('regex')));
              console.log('Local MiniLM verified query-only hybrid search and separate pattern matching');
              break;
            }
            if (i===49) assert.fail(JSON.stringify(result.branches));
            await wait(250);
          }
        }
        if (process.env.INTELLI_HORIZON_TEST_DIR && process.env.INTELLI_HORIZON_PYTHON) {
          await promisify(execFile)(process.env.INTELLI_HORIZON_PYTHON,['-m','unittest','test_personal'],{
            cwd:process.env.INTELLI_HORIZON_TEST_DIR,timeout:30000,
            env:{...process.env,INTELLI_PERSONAL_LAB_SOCKET:server.socketPath},
          });
          assert.equal((await pool.query('SELECT count(*) FROM kb_current WHERE version=2')).rows[0].count,'2');
          console.log('Horizon FastMCP to the private API passed');
          assert.match((await read()).index.find(n=>n.item.title==='Gateway')!.raw,/Amethyst parasol/);
        }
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
    await second.call('search_notes',{query:'purple'},'forbidden');
    assert.equal((await pool.query("SELECT event->>'status' AS status FROM kb_journal WHERE job=$1",[pending.id])).rows[0].status,'revoked');
    assert.equal((await pool.query('SELECT count(*) FROM kb_current')).rows[0].count,count);
    await second.close();

    // Force multiple batches using only disposable documents. A model failure
    // must not erase the completed first batch or leak its exception to clients.
    const paragraphs=Array.from({length:67},(_,i)=>'Synthetic section '+i);
    const next=prepareImport({...source,notes:[{...source.notes[1],raw:[...paragraphs,paragraphs[0]].join('\n\n')}]});
    await pool.query('UPDATE kb_revisions SET document=$1 WHERE id=$2',[next.notes[0].document,source.notes[1].noteId]);
    let attempts=0;
    await buildIndex(pool,{...model,version:'batch',async encode(){
      if (++attempts===35) throw Error('sensitive model error');
      return [0,1];
    }});
    const partial=await checkpoint();
    assert.equal(partial.indexed,32);
    assert.equal(partial.reason,'encoding_failed');
    assert.doesNotMatch(JSON.stringify(partial),/sensitive/);
    encoded.length=0;
    await buildIndex(pool,{...model,version:'batch'});
    assert.equal(encoded.length,partial.total-32);
    assert.equal((await checkpoint()).status,'ready');
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM kb_vectors')).rows[0].n,partial.total);
    console.log('Independent personal MCP sessions, API, version conflicts, links, permissions, database reader and encrypted recovery passed');
  } finally {
    await server.close();
    await web.end();
    await reader.end();
    await writer.end();
    await pool.end();
    rmSync(root,{recursive:true,force:true});
  }
});
