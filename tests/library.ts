import {chromium} from 'playwright-core';
import {readFileSync} from 'node:fs';
import {execFileSync,spawn,spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,mkdirSync,rmSync,symlinkSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {request} from 'node:http';
import {setTimeout as sleep} from 'node:timers/promises';
import assert from 'node:assert/strict';

const tmp=mkdtempSync(join(tmpdir(),'library-'));
const git=(...args:string[])=>execFileSync('git',['-C',tmp,...args]);
const socket=join(tmp,'http.sock');
const host='reader.test:8452';
const project=()=>execFileSync(process.execPath,['scripts/project-brain.ts',tmp,tmp]);
const studyId='019b47c2-8e31-7210-a54b-921f63e407ac';
const study='---\nid: "'+studyId.toUpperCase()+'"\ntitle: Study\n---\nResearch';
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
  writeFileSync(join(tmp,'library.html'),'Private reader');
  writeFileSync(join(tmp,'library.js'),'/* private asset */');
  git('init','-q','-b','main');
  git('config','user.name','Test');
  git('config','user.email',owner);
  mkdirSync(join(tmp,'wiki'));
  writeFileSync(join(tmp,'home.md'),raw);
  writeFileSync(join(tmp,'wiki/Study.md'),study);
  writeFileSync(join(tmp,'AGENTS.md'),'ignored');
  symlinkSync('/etc/passwd',join(tmp,'wiki/link.md'));
  git('add','home.md','wiki','AGENTS.md');
  git('commit','-qm','seed');
  writeFileSync(join(tmp,'home.md'),'Uncommitted');
  project();
  for(let i=0;i<50 && !existsSync(socket);i++) await sleep(40);
  for (const path of ['/knowledge','/knowledge/library.js','/knowledge/list','/knowledge/note/'+'0'.repeat(64),'/knowledge/download/'+'0'.repeat(64)]) {
    for (const login of ['', 'other@example.test']) {
      const denied = await get(path, {'tailscale-user-login':login});
      assert.equal(denied.status,403);
      assert.equal(denied.body,'Private workspace');
    }
    assert.equal((await get(path,{},'POST')).status,405);
  }
  assert.equal((await get('/knowledge')).body,'Private reader');
  assert.equal((await get('/knowledge/list',{'sec-fetch-site':'cross-site'})).status,403);
  assert.equal((await get('/knowledge/library.js',{'sec-fetch-site':'same-origin'})).status,200);
  assert.equal((await get('/knowledge/owner')).status,404);
  assert.equal(JSON.parse((await get('/knowledge/list')).body).total,2);
  for(const [k,v] of Object.entries({'tailscale-user-login':'','x-forwarded-host':'wrong',origin:'https://other.test','tailscale-funnel-request':'1','x-forwarded-proto':'http'}))
    assert.equal((await get('/list',{[k]:v})).status,403);
  assert.equal((await get('/list',{'tailscale-user-login':'other'})).status,403);
  assert.equal((await get('/list',{},'POST')).status,405);
  assert.equal(JSON.parse((await get('/list')).body).total,2);
  assert.equal((await get('/note/'+studyId,{'tailscale-user-login':'other'})).status,403);
  assert.equal((await get('/download/'+studyId)).status,404);
  const results=JSON.parse((await get('/list?q=exact%20phrase')).body);
  assert.equal(results.total,1);
  const id=results.items[0].id;
  assert.equal((await get('/download/'+id)).body,raw);
  assert.equal((await get('/note/../../owner')).status,404);
  mkdirSync(join(tmp,'sources/articles'),{recursive:true});
  const path = 'sources/articles/review.md';
  writeFileSync(join(tmp,path),'---\ntitle: Team interviews\ntype: Article\ntags: [Product, Design]\nauthor: Research team\n---\n\n# Team interviews\n\nInterview customers about the forecast.\n'+'\nA longer interview report.\n'.repeat(60));
  for (let i=0;i<28;i++) {
    writeFileSync(join(tmp,'wiki','notes-'+i+'.md'),'# Business research '+i+'\n\nTeam interviews and market research.\n');
  }
  git('add','sources','wiki');
  git('commit','-qm','add collections');
  project();
  const search = async (query:string)=>JSON.parse((await get('/list?'+query)).body);
  const ranked = await search('q=team%20interviews');
  assert.equal(ranked.total,29);
  assert.equal(ranked.items[0].path,path);
  assert.equal(ranked.items.length,25);
  assert.equal((await search('q=team%20interviews&offset=25')).items.length,4);
  assert.ok(ranked.items[0].updated);
  const key=ranked.items[0].key;
  const scoped = await search('q=team%20forecast&type=Article&topic=Product&folder=sources');
  assert.equal(scoped.total,1);
  assert.equal(scoped.items[0].source,'Research team');
  assert.match(scoped.items[0].excerpt,/customers/);
  assert.equal((await search('since=2999-01-01')).total,0);
  assert.equal((await search('keys='+key)).total,1);
  assert.equal((await search('folder=sources/articles')).total,1);
  assert.equal((await search('sort=title')).items[0].title,'Business research 0');
  if (process.argv.includes('--browser')) {
    for (const name of ['library.html','library.js','library.css']) writeFileSync(join(tmp,name),readFileSync('dist/goals/'+name));
    symlinkSync(join(process.cwd(),'dist/goals/fonts'),join(tmp,'fonts'));
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
    try {
      for (const width of [320,850,1024,1280]) {
        const page=await browser.newPage({viewport:{width,height:width===850?375:850}});
        page.setDefaultTimeout(6000);
        const unexpected: string[]=[];
        await page.route('**/*',async route=>{
          const url=new URL(route.request().url());
          const path=url.pathname;
          if (url.origin==='https://'+host) {
            if (['/today.html','/review.html'].includes(path)) return route.fulfill({path:path.slice(1)});
            if (path.startsWith('/knowledge/') || path==='/knowledge') {
              const response=await new Promise<{body: Buffer;status: number;headers: Record<string,string>}>((resolve,reject)=>{
                request({path:path+url.search,socketPath:socket,headers},res=>{
                  const chunks: Buffer[]=[];
                  res.on('data',chunk=>chunks.push(chunk)).on('end',()=>resolve({
                    status:res.statusCode!,body:Buffer.concat(chunks),headers:{
                      'content-type':res.headers['content-type']!,
                      'content-security-policy':String(res.headers['content-security-policy']),
                      ...(res.headers['content-disposition']?{'content-disposition':res.headers['content-disposition']}:{}),
                    }}));
                }).on('error',reject).end();
              });
              return route.fulfill(response);
            }
          }
          unexpected.push(path);
          return route.abort();
        });
        await page.goto('https://'+host+(width===320?'/today.html':'/review.html'));
        await page.getByRole('link',{name:'Knowledge Base'}).click();
        await page.waitForURL('https://'+host+'/knowledge');
        const searchBox = page.getByRole('searchbox');
        const browse = page.locator('.browse');
        const toggleTree = async () => { if (await browse.isVisible()) await browse.click(); };
        const row = page.locator('.library-row').first();
        await row.waitFor();
        if (process.env.INTELLI_LIBRARY_PREVIEW) await page.screenshot({path:'dist/overview-'+width+'.png'});
        await toggleTree();
        await page.getByRole('button',{name:'Toggle sources'}).click();
        await page.getByRole('button',{name:/articles 1/i}).click();
        await page.getByText('1 note',{exact:true}).waitFor();
        await searchBox.fill('team forecast');
        await page.locator('.excerpt mark').first().waitFor();
        await page.getByRole('button',{name:'Filters'}).click();
        await page.getByRole('combobox',{name:'Type'}).selectOption('Article');
        await page.getByRole('combobox',{name:'Topic'}).selectOption('Product');
        await page.getByRole('button',{name:'Favorite Team interviews'}).click();
        await row.click();
        await page.locator('article').waitFor();
        if (process.env.INTELLI_LIBRARY_PREVIEW) await page.screenshot({path:'dist/preview-'+width+'.png'});
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await page.locator('.note-preview').evaluate(el=>el.scrollTop=320);
        await page.getByRole('link',{name:'Home',exact:true}).click();
        await page.getByRole('link',{name:'Knowledge Base'}).click();
        await page.locator('article').waitFor();
        assert.equal(await page.locator('.note-preview').evaluate(el=>el.scrollTop),320);
        await page.keyboard.press('Escape');
        await page.locator('.library-row:focus').waitFor();
        assert.equal(await searchBox.inputValue(),'team forecast');
        assert.equal(await page.getByRole('combobox',{name:'Topic'}).inputValue(),'Product');
        await toggleTree();
        await page.getByRole('button',{name:'Recently viewed'}).click();
        await page.getByText('1 note',{exact:true}).waitFor();
        await toggleTree();
        await page.getByRole('button',{name:'Overview'}).click();
        await page.getByRole('link',{name:/Team interviews/}).first().waitFor();
        await page.locator('.favorite-notes a').first().waitFor();
        if (process.env.INTELLI_LIBRARY_PREVIEW) await page.screenshot({path:'dist/favorites-'+width+'.png'});
        await toggleTree();
        await page.getByRole('button',{name:'Favorites',exact:true}).click();
        await page.getByRole('button',{name:'Favorite Team interviews'}).click();
        await page.getByText('Star a note to keep it here.').waitFor();
        await page.getByRole('button',{name:'Show all notes'}).click();
        await page.getByRole('button',{name:'Next'}).click();
        await page.getByRole('button',{name:'Previous'}).click();
        const target = page.locator('.library-row').nth(15);
        await target.scrollIntoViewIfNeeded();
        const position = () => page.locator('.library-results').evaluate(el=>el.scrollTop);
        const before = await position();
        assert.ok(before>0);
        await target.click();
        await page.locator('article').waitFor();
        await page.getByRole('button',{name:'Close preview'}).click();
        await page.locator('.library-row:focus').waitFor();
        assert.equal(await position(),before);
        await page.keyboard.press('Control+k');
        assert.ok(await searchBox.evaluate(el=>el===document.activeElement));
        await searchBox.fill('no-such-result');
        await page.getByText(/No matches/).waitFor();
        await page.getByRole('button',{name:'Show all notes'}).click();
        await searchBox.fill('home.md');
        await page.locator('.note-path mark').waitFor();
        await searchBox.fill('exact phrase');
        await page.locator('.library-row').filter({hasText:'One exact phrase'}).click();
        await page.locator('article').waitFor();
        const download=await page.getByRole('link',{name:'Download Markdown'}).getAttribute('href');
        assert.equal(download,'/knowledge/download/'+id);
        assert.equal((await get(download)).body,raw);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await page.locator('article a').first().click();
        await page.getByText('Research',{exact:true}).first().waitFor();
        assert.equal(new URL(page.url()).hash,'#'+studyId);
        if (width===1280) {
          await page.locator('.note-preview').getByRole('button',{name:'Favorite Study'}).click();
          git('mv','wiki/Study.md','sources/Moved.md');
          writeFileSync(join(tmp,'sources/Moved.md'),study.replace('Study','Moved').replace('Research','New evidence'));
          git('add','sources/Moved.md');
          git('commit','-qm','move a favorite');
          project();
          const file = join(tmp,'library.json');
          writeFileSync(file,JSON.stringify({...JSON.parse(readFileSync(file,'utf8')),personal:true}));
          await page.reload();
          await page.getByText(/^Personal · /).waitFor();
          await page.getByText('New evidence',{exact:true}).first().waitFor();
          await page.keyboard.press('Escape');
          for (const name of ['Favorites','Recently viewed']) {
            await page.getByRole('button',{name,exact:true}).click();
            const moved = page.locator('.library-row').filter({hasText:'Moved'});
            await moved.waitFor();
            assert.equal(await moved.getAttribute('href'),'#'+studyId);
          }
          await page.locator('.library-row').filter({hasText:'Moved'}).click();
          await page.locator('article').waitFor();
        }
        await page.getByRole('navigation').getByRole('link',{name:'Home'}).click();
        await page.waitForURL('https://'+host+'/today.html');
        await page.getByRole('link',{name:'Knowledge Base'}).click();
        await page.locator('article').waitFor();
        await page.route('**/knowledge/list?*',route=>route.fulfill({status:403,body:'Private workspace'}));
        await page.keyboard.press('Escape');
        await searchBox.fill('denied');
        await page.getByText(/Access denied/).waitFor();
        assert.equal(await page.locator('.library-row,article,.collections').count(),0);
        assert.deepEqual(unexpected,[]);
        await page.close();
        console.log('Same-origin reader verified at',width);
      }
    } finally {await browser.close();}
  }
  writeFileSync(join(tmp,path),'# Updated interviews');
  git('add',path);
  git('commit','-qm','edit');
  project();
  assert.equal((await search('keys='+key)).items[0].title,'Updated interviews');
  const file = (name:string)=>readFileSync(join(tmp,name),'utf8');
  const registry = 'intelli-note-keys.json';
  const migrate = (...args:string[])=>spawnSync(process.execPath,['scripts/backfill-note-ids.ts',tmp,...args],{encoding:'utf8'});
  assert.notEqual(migrate('--write').status,0); // The uncommitted home edit must survive.
  assert.equal(file('home.md'),'Uncommitted');
  git('restore','home.md');
  const frozen = 'wiki/notes-0.md';
  const frozenText = file(frozen);
  const legacy = '\uFEFF---\r\ntitle: Test\r\n---\r\nBody\r\n';
  writeFileSync(join(tmp,'wiki/test.md'),legacy);
  writeFileSync(join(tmp,'index.md'),'# Generated index');
  writeFileSync(join(tmp,'policy.json'),JSON.stringify({frozen:[frozen],generated:['index.md']}));
  git('add','wiki/test.md','index.md');
  git('commit','-qm','add protected records');
  const policy = ['--policy',join(tmp,'policy.json')];
  const dry=migrate(...policy);
  assert.equal(dry.status,0,dry.stderr);
  assert.match(dry.stdout,/Would assign 32 IDs/);
  assert.equal(file('home.md'),raw);
  assert.ok(!existsSync(join(tmp,registry)));
  const written=migrate(...policy,'--write');
  assert.equal(written.status,0,written.stderr);
  assert.equal(file('wiki/test.md').replace(/^id: .+\r\n/m,''),legacy);
  assert.equal(file('home.md').replace(/^id: .+\n/m,''),raw);
  assert.equal(file(frozen),frozenText);
  assert.equal(file('index.md'),'# Generated index');
  assert.equal(file('AGENTS.md'),'ignored');
  assert.equal(file(process.argv.includes('--browser')?'sources/Moved.md':'wiki/Study.md').split('\n')[1],study.split('\n')[1]);
  git('add','-u');
  git('add',registry);
  git('commit','-qm','assign permanent IDs');
  assert.match(migrate('--write').stdout,/Assigned 0 IDs/);
  assert.equal(git('diff').length,0);
  project();
  const original=(await search('keys='+key)).items[0];
  assert.match(original.noteId,/^[\da-f-]{36}$/);
  const fixed=(await search('q=Generated%20index')).items[0].noteId;
  const archived=(await search('q=Business%20research%200')).items[0].noteId;
  const moved='wiki/renamed.md';
  const edited=file(path).replace('# Updated interviews','# Further edits');
  git('mv',path,moved);
  git('mv',frozen,'wiki/archived.md');
  writeFileSync(join(tmp,moved),edited);
  writeFileSync(join(tmp,'index.md'),'# Fresh index');
  mkdirSync(join(tmp,'sources/articles'),{recursive:true});
  writeFileSync(join(tmp,path),'# Replacement');
  git('add','-u');
  git('add',path);
  git('commit','-qm','move and reuse path');
  project();
  assert.equal((await search('keys='+key)).items[0].path,moved);
  const read = async (uuid:string)=>JSON.parse((await get('/note/'+uuid)).body).note;
  assert.equal((await read(fixed)).raw,'# Fresh index');
  assert.equal((await read(archived)).path,'wiki/archived.md');
  const current=await read(original.noteId);
  assert.equal(current.key,key);
  assert.equal(current.raw,edited);
  assert.equal((await get('/download/'+current.id)).body,edited);
  assert.equal((await get('/download/'+original.id)).status,404);
  assert.equal((await get('/note/'+original.id)).status,404);
  const last=file('library.json');
  for (const invalid of [edited, '---\nid: bad\n---\n', '---\nid: '+studyId+'\nid: '+studyId+'\n---\n']) {
    writeFileSync(join(tmp,path),invalid);
    git('commit','-qam','invalid identity');
    assert.notEqual(migrate('--write').status,0);
    assert.equal(git('diff').length,0);
    assert.notEqual(spawnSync(process.execPath,['scripts/project-brain.ts',tmp,tmp]).status,0);
    assert.equal(file('library.json'),last);
  }
  writeFileSync(join(tmp,path),'---\nid: 14accf12-c0bc-4cab-acc4-fa3540c4f676\n---\n# Replacement');
  git('rm','-f','home.md',moved);
  git('commit','-qam','remove');
  project();
  assert.equal((await get('/note/'+original.noteId)).status,404);
  assert.equal((await get('/note/'+id)).status,404);
  assert.equal((await search('keys='+key)).total,0);
  assert.equal(JSON.parse((await get('/list')).body).total,32);
  console.log('Verified committed notes, access checks, exact download and atomic replacement');
} finally {
  proc.kill();
  rmSync(tmp,{recursive:true,force:true});
}
