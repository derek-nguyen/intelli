import {chromium,type Route} from 'playwright-core';
import {readFileSync} from 'node:fs';
import {buildIndex,libraryApi} from '../server/library-api.ts';
import {createHash,randomUUID} from 'node:crypto';
import {gitFor,readLibrary} from '../scripts/library-notes.ts';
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
const digest=(text:string)=>createHash('sha256').update(text).digest('hex');
function fixture(path:string,title:string,raw:string,noteId:string=randomUUID()) {
  return {path,title,raw,noteId,key:digest(noteId).slice(0,24),id:digest(path+'\0'+raw),updated:'2026-01-01T00:00:00.000Z'};
}
const notes=new Map<string,ReturnType<typeof fixture>>();
let index:ReturnType<typeof buildIndex>|undefined;
const apiSocket=join(tmp,'api.sock');
const api=libraryApi(async ()=>{
  if (!index) throw Error('No personal collection');
  return index;
});
api.listen(apiSocket);
function publish() {
  const rows=[...notes.values()];
  const revision=digest(JSON.stringify(rows)).slice(0,40);
  index=buildIndex(revision,rows);
}
const studyId='019b47c2-8e31-7210-a54b-921f63e407ac';
const study='---\nid: "'+studyId.toUpperCase()+'"\ntitle: Study\n---\nResearch';
const owner='reader@example.test';
const raw='---\ntitle: Notes\n---\n\nOne exact phrase.\r\n[[wiki/Study]]\n';
writeFileSync(join(tmp,'owner'),owner);
const proc=spawn(process.execPath,['server/library.ts',socket,apiSocket,tmp,join(tmp,'owner'),host],{stdio:'inherit'});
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
  writeFileSync(join(tmp,'library.json'),JSON.stringify({format:3,personal:true,revision:'1'.repeat(40),notes:[]}));
  for(let i=0;i<50 && !existsSync(socket);i++) await sleep(40);
  assert.equal((await get('/list')).status,503); // Even an old personal snapshot cannot serve as fallback.
  notes.set('home.md',fixture('home.md','Notes',raw));
  notes.set('wiki/Study.md',fixture('wiki/Study.md','Study',study,studyId));
  publish();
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
  const search = async (query:string)=>JSON.parse((await get('/list?'+query)).body);
  const sample = [
    '# Intelli', '','~~~text', '+---+--->', '~~~','', '┌──────┐', '│ Flow │', '└──────┘','',
    '**Read** the [guide](https://example.test/long/path) and [[wiki/Study|notes]].',
    'https://example.test/'+'long'.repeat(80),
  ].join('\n');
  const precision=[
    fixture('wiki/setup.md','Using Intelli',sample),
    fixture('wiki/exact.md','Intelli',sample),
    fixture('wiki/research.md','Research','Try Intelli today.'),
    ...Array.from({length:30},(_,i)=>fixture('wiki/ai-'+i+'.md','Artificial intelligence '+i,'Partial match')),
  ];
  index=buildIndex('a'.repeat(40),precision);
  const matches=await search('q=INTELLI');
  assert.equal(matches.total,33);
  assert.deepEqual(matches.items.slice(0,3).map((n:{title:string})=>n.title),['Intelli','Using Intelli','Research']);
  assert.match(matches.items[0].excerpt,/Read the guide and notes\./);
  assert.doesNotMatch(matches.items[0].excerpt,/https:|long|\*|┌|Flow|---|\[|~~/);
  assert.equal((await search('q=Intelli&sort=title')).items[0].title,'Artificial intelligence 0');
  assert.equal((await search('q=%5B')).total,2);
  assert.equal((await get('/download/'+precision[0].id)).body,sample);
  const path = 'sources/articles/review.md';
  const review=fixture(path,'Team interviews','---\ntitle: Team interviews\ntype: Article\ntags: [Product, Design]\nauthor: Research team\n---\n\n# Team interviews\n\nInterview customers about the forecast.\n'+'\nA longer interview report.\n'.repeat(60));
  notes.set(path,review);
  for (let i=0;i<28;i++) {
    const name='wiki/notes-'+i+'.md';
    notes.set(name,fixture(name,'Business research '+i,'# Business research '+i+'\n\nTeam interviews and market research.\n'));
  }
  publish();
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
    const tableNote=fixture('wiki/requests.md','Choosing a request pattern',[
      '| Pattern | When to use it | Design choice |',
      '|---|---|---|',
      '| **Atomic** | One distinct action | Give `get_note` and `delete_note` separate names. |',
      '| Batch | Related edits | See [[wiki/Study]] for A\\|B. |',
      '| Short row | Leave the final cell empty |',
      '',
      '| Group | Owner | State | Review | Count | Total |',
      '| --- | --- | :---: | --- | ---: | ---: |',
      '| Work | Ada | Ready | <img src="https://example.invalid/image"> | 2 | 45 |',
      '',
      '~~~',
      '| literal | code |',
      '| --- | --- |',
      '~~~',
    ].join('\n'));
    notes.set(tableNote.path,tableNote);
    publish();
    assert.equal((await get('/download/'+tableNote.id)).body,tableNote.raw);
    for (const name of ['library.html','library.js','library.css']) writeFileSync(join(tmp,name),readFileSync('dist/goals/'+name));
    symlinkSync(join(process.cwd(),'dist/goals/fonts'),join(tmp,'fonts'));
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
    try {
      for (const width of [320,390,850,1024,1280]) {
        const page=await browser.newPage({viewport:{width,height:width===850?375:850}});
        page.setDefaultTimeout(6000);
        const unexpected: string[]=[];
        const serve=async (route:Route)=>{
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
        };
        await page.route('**/*',serve);
        // An MCP reader link must work before the owner has any saved navigation state.
        const direct=await browser.newPage({viewport:page.viewportSize()});
        await direct.route('**/*',serve);
        await direct.goto('https://'+host+'/knowledge/#'+studyId);
        await direct.locator('.note-preview').getByRole('heading',{name:'Study',exact:true}).waitFor({timeout:6000});
        assert.equal(await direct.locator('article').innerText(),'Research');
        await direct.goto('https://'+host+'/knowledge/#'+tableNote.noteId);
        await direct.getByRole('heading',{name:tableNote.title,exact:true}).waitFor();
        if (process.env.INTELLI_LIBRARY_PREVIEW) await direct.screenshot({path:'dist/tables-'+width+'.png'});
        const tables=direct.getByRole('table');
        assert.equal(await tables.count(),2);
        const first=tables.first();
        assert.deepEqual(await first.getByRole('columnheader').allTextContents(),['Pattern','When to use it','Design choice']);
        assert.equal(await first.getByRole('cell').count(),9);
        assert.ok(await first.locator('..').evaluate(el=>el.scrollWidth<=el.clientWidth));
        assert.equal(await first.locator('strong').innerText(),'Atomic');
        assert.deepEqual(await first.locator('code').allTextContents(),['get_note','delete_note']);
        assert.equal(await first.getByRole('link').getAttribute('href'),'#'+studyId);
        assert.match(await first.innerText(),/A\|B/);
        assert.equal(await direct.locator('article img').count(),0);
        assert.match(await direct.locator('article pre').innerText(),/\| literal \| code \|/);
        assert.equal(await tables.last().getByRole('cell').last().evaluate(el=>getComputedStyle(el).textAlign),'right');
        assert.ok(await direct.locator('.note-preview').evaluate(el=>el.scrollWidth<=el.clientWidth));
        if (width===320) {
          const scroller=tables.last().locator('..');
          await scroller.focus();
          await direct.keyboard.press('ArrowRight');
          await direct.waitForFunction(()=>document.activeElement!.scrollLeft>0,null,{timeout:2000});
        }
        await direct.close();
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
        await page.getByRole('searchbox',{name:'Search in sources/articles'}).waitFor();
        await searchBox.fill('team interviews');
        await page.getByRole('button',{name:'Search all notes'}).click();
        assert.equal(await searchBox.inputValue(),'team interviews');
        await page.getByText('1–25 of 29 notes').waitFor();
        await toggleTree();
        await page.getByRole('button',{name:/articles 1/i}).click();
        assert.equal(await searchBox.inputValue(),'team interviews');
        await page.getByText('1 note',{exact:true}).waitFor();
        assert.ok(await page.locator('.library-filter button span').isVisible());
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
        await searchBox.and(page.locator(':focus')).waitFor();
        await searchBox.fill('no-such-result');
        await page.getByText(/No matches/).waitFor();
        await page.getByRole('button',{name:'Clear search and filters'}).click();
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
          notes.delete('wiki/Study.md');
          notes.set('sources/Moved.md',fixture('sources/Moved.md','Moved',study.replace('Study','Moved').replace('Research','New evidence'),studyId));
          publish();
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
        await page.route('**/knowledge/list?*',route=>new URL(route.request().url()).searchParams.get('q')==='denied'
          ? route.fulfill({status:403,body:'Private workspace'}) : route.fallback());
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
  const moved='wiki/renamed.md';
  const edited='# Updated interviews';
  notes.delete(path);
  notes.set(moved,fixture(moved,'Updated interviews',edited,review.noteId));
  notes.set(path,fixture(path,'Replacement','# Replacement'));
  publish();
  assert.equal((await search('keys='+key)).items[0].path,moved);
  const current=JSON.parse((await get('/note/'+review.noteId)).body).note;
  assert.equal(current.title,'Updated interviews');
  assert.equal(current.key,key);
  assert.equal((await get('/download/'+current.id)).body,edited);
  assert.equal((await get('/download/'+review.id)).status,404);
  assert.equal((await get('/note/'+review.id)).status,404);
  notes.delete(moved);
  notes.delete('home.md');
  publish();
  assert.equal((await get('/note/'+review.noteId)).status,404);
  assert.equal((await get('/note/'+id)).status,404);
  assert.equal((await search('keys='+key)).total,0);

  // Exercise the standalone UUID backfill on an isolated legacy checkout.
  git('init','-q','-b','main');
  git('config','user.name','Test');
  git('config','user.email',owner);
  mkdirSync(join(tmp,'wiki'));
  mkdirSync(join(tmp,'sources/articles'),{recursive:true});
  writeFileSync(join(tmp,'home.md'),raw);
  writeFileSync(join(tmp,'wiki/Study.md'),study);
  writeFileSync(join(tmp,'AGENTS.md'),'ignored');
  symlinkSync('/etc/passwd',join(tmp,'wiki/link.md'));
  writeFileSync(join(tmp,path),edited);
  for (const note of notes.values()) {
    if (note.path.startsWith('wiki/notes-')) writeFileSync(join(tmp,note.path),note.raw);
  }
  git('add','home.md','wiki','sources','AGENTS.md');
  git('commit','-qm','seed');
  const legacyNotes=()=>readLibrary(gitFor(tmp),'HEAD').items;
  const legacyKey=legacyNotes().find(n=>n.path===path)!.key;
  assert.equal(legacyNotes().length,31);
  writeFileSync(join(tmp,'home.md'),'Uncommitted');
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
  assert.equal(file('wiki/Study.md').split('\n')[1],study.split('\n')[1]);
  git('add','-u');
  git('add',registry);
  git('commit','-qm','assign permanent IDs');
  assert.match(migrate('--write').stdout,/Assigned 0 IDs/);
  assert.equal(git('diff').length,0);
  const assigned=legacyNotes();
  const original=assigned.find(n=>n.key===legacyKey)!;
  assert.match(original.noteId!,/^[\da-f-]{36}$/);
  const fixed=assigned.find(n=>n.path==='index.md')!.noteId;
  const archived=assigned.find(n=>n.path===frozen)!.noteId;
  const revised=file(path).replace('# Updated interviews','# Further edits');
  git('mv',path,moved);
  git('mv',frozen,'wiki/archived.md');
  writeFileSync(join(tmp,moved),revised);
  writeFileSync(join(tmp,'index.md'),'# Fresh index');
  mkdirSync(join(tmp,'sources/articles'),{recursive:true});
  writeFileSync(join(tmp,path),'# Replacement');
  git('add','-u');
  git('add',path);
  git('commit','-qm','move and reuse path');
  const renamed=legacyNotes();
  assert.equal(renamed.find(n=>n.key===legacyKey)?.path,moved);
  assert.equal(renamed.find(n=>n.noteId===fixed)?.raw,'# Fresh index');
  assert.equal(renamed.find(n=>n.noteId===archived)?.path,'wiki/archived.md');
  assert.equal(renamed.find(n=>n.noteId===original.noteId)?.raw,revised);
  for (const invalid of [revised, '---\nid: bad\n---\n', '---\nid: '+studyId+'\nid: '+studyId+'\n---\n']) {
    writeFileSync(join(tmp,path),invalid);
    git('commit','-qam','invalid identity');
    assert.notEqual(migrate('--write').status,0);
    assert.equal(git('diff').length,0);
    assert.throws(legacyNotes);
  }
  await new Promise<void>(resolve=>api.close(()=>resolve()));
  assert.equal((await get('/list')).status,503);
  assert.equal((await get('/note/'+studyId)).status,503);
  console.log('Verified personal API, access checks, exact download, atomic replacement and offline UUID migration');
} finally {
  api.close();
  proc.kill();
  rmSync(tmp,{recursive:true,force:true});
}
