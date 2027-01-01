// Explicit opt-in to an existing deployment. Do not log note contents or persist browser state.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const origin=new URL(process.argv[2]);
assert.equal(origin.protocol,'https:');
assert.equal(origin.port,'8452');
const reader = origin.origin + '/knowledge';
const preview=process.argv[3]==='--preview';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  for(const [width,height] of [[320,720],[375,850],[850,375],[1280,900]]) {
    const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
    const errors: string[]=[];
    page.on('pageerror',e=>errors.push(e.name));
    page.setDefaultTimeout(7000);
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin===origin.origin && preview && ['/','/today.html','/review.html'].includes(url.pathname)) {
        await route.fulfill({contentType:'text/html',body:readFileSync('dist/hosted/'+(url.pathname==='/'?'index.html':url.pathname.slice(1)))});
      } else if(url.origin === origin.origin) await route.continue();
      else { errors.push('unexpected outbound request');await route.abort(); }
    });
    const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.goto(origin.origin+(width===375?'/review.html':'/'));
    await page.getByRole('link',{name:'Knowledge Base'}).click();
    await page.waitForURL(url => url.origin === origin.origin && /^\/knowledge\/?$/.test(url.pathname));
    const search=page.getByRole('searchbox');
    await page.locator('.library-row').first().waitFor();
    await fits();
    const browse=page.getByRole('button',{name:'Browse collection'});
    if (await browse.isVisible()) await browse.click();
    await page.getByRole('button',{name:/All notes/}).click();
    await page.getByRole('button',{name:'Next',exact:true}).click();
    await page.getByRole('button',{name:'Previous',exact:true}).click();
    await search.fill('unmatched-test-837c9bf7');
    await page.getByText(/No matches/).waitFor();
    await search.fill('home.md');
    await page.locator('.library-row').filter({has:page.locator('.note-path',{hasText:'home.md'})}).first().click();
    const article=page.locator('article');
    await article.waitFor();
    await fits();
    const link=page.getByRole('link',{name:'Download Markdown'});
    const [download]=await Promise.all([page.waitForEvent('download'),link.click()]);
    const raw=readFileSync(await download.path());
    const note=await page.request.get(reader+'/note/'+new URL(page.url()).hash.slice(1));
    assert.ok(raw.equals(Buffer.from((await note.json()).note.raw)));
    await article.locator('a[href^="#"]').first().click();
    await article.waitFor();
    await fits();
    await page.getByRole('button',{name:'Close preview'}).click();
    await page.locator('.library-row').first().waitFor();
    await page.getByRole('navigation').getByRole('link',{name:'Home'}).click();
    await page.waitForURL(origin.origin+'/today.html');
    assert.equal(errors.length,0);
    await page.close();
    console.log('Navigation, search, download, linked note and return passed at',width);
  }
} finally { await browser.close(); }
