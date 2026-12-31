// Host-side operator tool. Never run against a checkout supplied by an untrusted build.
import {execFileSync,spawnSync} from 'node:child_process';
import {existsSync, lstatSync, readFileSync, readdirSync, realpathSync, statfsSync, unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {strict as assert} from 'node:assert';

const root = '/docker/personal/intelli';
const [release, mode = '--dry-run', ...images] = process.argv.slice(2);
assert(/^[a-z0-9][a-z0-9_-]+$/.test(release ?? '') && ['--dry-run','--apply'].includes(mode),
  'Usage: node post-release-cleanup.ts RELEASE_DIRECTORY [--dry-run|--apply] [sha256:REVIEW_IMAGE ...]');
const rollout = join(root,'backend/rollout');
const dir = join(rollout,release);
assert.equal(realpathSync(dir),dir);
const read = (path:string) => readFileSync(path,'utf8').trim();
const run = (command:string,...args:string[]) => execFileSync(command,args,{cwd:root,encoding:'utf8'}).trim();
const idPattern = /^sha256:[0-9a-f]{64}$/;
function pins(path:string) {
  const lines=read(path).split('\n');
  return ['INTELLI_IMAGE','INTELLI_API_IMAGE'].map(name=>{
    const values=lines.filter(line=>line.startsWith(name+'=')).map(line=>line.slice(name.length+1));
    assert(values.length===1 && idPattern.test(values[0]),'Missing or ambiguous pin for '+name);
    return values[0];
  });
}
const active=pins(join(dir,'env.approved'));
const previous=pins(join(dir,'env.before'));
const protectedIds=new Set([...active,...previous]);
for (const file of readdirSync(root).filter(f=>/^tested-.*\.txt$/.test(f))) protectedIds.add(read(join(root,file)));
function checkLive() {
  assert.deepEqual(pins(join(root,'.env')),active,'Wrong release directory or pins changed');
  for(const id of [...active,...previous]) {
    assert.equal(run('docker','image','inspect','--format','{{.Id}}',id),id);
  }
  const app=run('docker','inspect','--format','{{.State.Health.Status}} {{.Image}} {{range .Mounts}}{{if eq .Destination "/site"}}{{.Name}} {{.RW}}{{end}}{{end}}','intelli-app-1');
  assert.equal(app,'healthy '+active[1]+' '+active[0]+' false','Web mount or app unhealthy');
  assert.equal(run('docker','inspect','--format','{{.State.Health.Status}}','intelli-db-1'),'healthy');
}
function checkReview(id:string) {
  assert(idPattern.test(id) && !protectedIds.has(id),'Expected an unprotected, full image ID');
  const [image]=JSON.parse(run('docker','image','inspect',id));
  assert(image.Id===id && image.RepoTags.length===1 && image.RepoTags[0].startsWith('intelli-review:')
    && image.Config.Labels?.['org.opencontainers.image.source']==='https://github.com/derek-nguyen/intelli'
    && image.Config.Labels['io.intelli.review'],'Only single-tag Intelli review images are eligible');
  const containers=run('docker','ps','-aq','--no-trunc').split('\n');
  const use=run('docker','inspect','--format','{{.Image}} {{range .Mounts}}{{if eq .Type "image"}}{{.Name}} {{end}}{{end}}',...containers);
  assert(!use.includes(id) && !use.includes(image.RepoTags[0]),'Container dependency');
  assert(!run('docker','ps','-aq','--filter','ancestor='+id),'Container uses a descendant');
  const all=[...new Set(run('docker','image','ls','--no-trunc','-aq').split('\n'))];
  const layers=run('docker','image','inspect','--format','{{.Id}} {{.RootFS.Layers}}',...all);
  const prefix=image.RootFS.Layers.join(' ');
  assert(!layers.split('\n').some(line=>!line.startsWith(id+' ') && line.includes('['+prefix)),'Shared image or child');
  return image.RepoTags[0];
}
assert(existsSync(join(dir,'recovery.sha256')), 'Missing release backup checksum');
checkLive();
console.log(mode,release,'current and rollback image pairs verified');
for (const name of readdirSync(rollout)) {
  const checksum=join(rollout,name,'recovery.sha256');
  if(!existsSync(checksum)) continue;
  run('sha256sum','--check','--status',checksum);
  const days=Math.floor((Date.now()-lstatSync(checksum).mtimeMs)/86400000);
  console.log('Backup verified',name,days<30?'retain':'review retention and restore evidence');
}
const scratch=join(dir,'scratch');
const logs:string[]=[];
function checkLog(path:string) {
  const stat=lstatSync(path);
  assert(stat.isFile() && stat.uid===0 && stat.nlink===1,'Unexpected log type or owner');
  const check=spawnSync('fuser',['-s',path]);
  assert(check.status===1 && !check.stderr.length,'Log busy or unreadable');
}
if(existsSync(scratch)) {
  assert.equal(realpathSync(scratch),scratch);
  assert.equal(lstatSync(scratch).uid,0);
  assert.equal(lstatSync(scratch).mode & 0o777,0o700);
  for(const name of readdirSync(scratch)) {
    if(!/^(build|install|test|browser|preview|typecheck)\.log$/.test(name)) continue;
    const path=join(scratch,name);
    checkLog(path);
    logs.push(path);
  }
}
assert.equal(new Set(images).size,images.length,'Duplicate image');
for(const id of images) console.log('Review image',checkReview(id),id);
for(const log of logs) console.log('Scratch log',log);
const free=()=>{const s=statfsSync(root,{bigint:true});return s.bavail*s.bsize};
const before=free();
assert.equal(run('git','-C','/root/intelli','rev-parse','--show-toplevel'),'/root/intelli');
if(mode==='--apply') {
  for(const id of images) {
    checkLive();
    checkReview(id);
    console.log(run('docker','image','rm','--no-prune',id));
  }
  for(const log of logs) {
    checkLog(log);
    unlinkSync(log);
  }
  checkLive();
  console.log('Observed filesystem free-space change (bytes)', String(free()-before));
}
console.log('Review remaining worktrees using the post-release checklist');
console.log(run('git','-C','/root/intelli','worktree','list','--porcelain'));
