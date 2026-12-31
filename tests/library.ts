import {execFileSync,spawn} from 'node:child_process';
import {mkdtempSync,writeFileSync,mkdirSync,rmSync,symlinkSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {request} from 'node:http';
import {setTimeout as sleep} from 'node:timers/promises';
import assert from 'node:assert/strict';

const tmp=mkdtempSync(join(tmpdir(),'library-'));
const git=(...args:string[])=>execFileSync('git',['-C',tmp,...args]);
const socket=join(tmp,'http.sock');
const host='reader.test:8462';
const project=()=>execFileSync(process.execPath,['scripts/project-brain.ts',tmp,tmp]);
const owner='reader@example.test';
const raw='---\ntitle: Notes\n---\n\nOne exact phrase.\r\n[[wiki/Study]]\n';
writeFileSync(join(tmp,'owner'),owner);
const proc=spawn(process.execPath,['server/library.ts',socket,tmp,tmp,join(tmp,'owner'),host],{stdio:'inherit'});
const headers={'x-forwarded-host':host,'x-forwarded-proto':'https','tailscale-user-login':owner};
function get(path:string, overrides:Record<string,string>={}, method='GET') {
  return new Promise<{status:number; body:string}>((resolve,reject)=>{
    request({path,socketPath:socket,headers:{...headers,...overrides},method},res=>{
      assert.match(res.headers['cache-control']!,/no-store/);
      let body='';
      res.setEncoding('utf8').on('data',chunk=>body+=chunk).on('end',()=>resolve({status:res.statusCode!,body}));
    }).on('error',reject).end();
  });
}
try {
  git('init','-q','-b','main');
  git('config','user.name','Test');
  git('config','user.email',owner);
  mkdirSync(join(tmp,'wiki'));
  writeFileSync(join(tmp,'home.md'),raw);
  writeFileSync(join(tmp,'wiki/Study.md'),'Research');
  writeFileSync(join(tmp,'AGENTS.md'),'ignored');
  symlinkSync('/etc/passwd',join(tmp,'wiki/link.md'));
  git('add','home.md','wiki','AGENTS.md');
  git('commit','-qm','seed');
  writeFileSync(join(tmp,'home.md'),'Uncommitted');
  project();
  for(let i=0;i<50 && !existsSync(socket);i++) await sleep(40);
  for(const [k,v] of Object.entries({'tailscale-user-login':'','x-forwarded-host':'wrong',origin:'https://other.test','tailscale-funnel-request':'1','x-forwarded-proto':'http'}))
    assert.equal((await get('/list',{[k]:v})).status,403);
  assert.equal((await get('/list',{'tailscale-user-login':'other'})).status,403);
  assert.equal((await get('/list',{},'POST')).status,405);
  assert.equal(JSON.parse((await get('/list')).body).total,2);
  const results=JSON.parse((await get('/list?q=exact%20phrase')).body);
  assert.equal(results.total,1);
  const id=results.items[0].id;
  assert.equal((await get('/download/'+id)).body,raw);
  assert.equal((await get('/note/../../owner')).status,404);
  git('rm','-f','home.md');
  git('commit','-qm','remove');
  project();
  assert.equal((await get('/note/'+id)).status,404);
  assert.equal(JSON.parse((await get('/list')).body).total,1);
  console.log('Verified committed notes, access checks, exact download and atomic replacement');
} finally {
  proc.kill();
  rmSync(tmp,{recursive:true,force:true});
}
