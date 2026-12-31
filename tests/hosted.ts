import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright-core';
import {readFileSync} from 'node:fs';

const [base, version, broken, receipt] = process.argv.slice(2);
const studio = broken === '--studio';
assert.ok(base && version && (studio || (broken && receipt)), 'Expected URL, version and --studio or broken image and receipt');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const file = new URL('../filing-desk.html', import.meta.url).href;
const promote = (tested: string, approval: string) => execFileSync('sh',['deploy/promote.sh',tested,approval], {stdio:'pipe'});
const replace = (image: string) => execFileSync('docker',['compose','up','-d','--wait','--wait-timeout','40','web'],
  {env:{...process.env,INTELLI_IMAGE:image},stdio:'inherit'});
// Synchronous Compose replacement invalidates every connection to the old container.
const request = (url: string) => fetch(url, {headers:{connection:'close'}});
async function checkVersion(expected: string) {
  const response = await request(base + '/version.txt');
  assert.equal((await response.text()).trim(), expected);
}
try {
  await checkVersion(version);
  for (const path of ['/.env','/src/catalog-data.ts','/src/catalog-data.js','/sec-cache/private.html','/.git/config','/filings.json','/scripts/build.py']) {
    assert.equal((await request(base + path)).status, 404, path);
  }
  for (const width of [320,390,1280]) {
    const context = await browser.newContext({viewport:{width,height:844}});
    const page = await context.newPage();
    const errors: string[] = [];
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(file);
    await page.locator('#fi-save').click();
    const saved = await page.evaluate(() => localStorage.getItem('filing-desk:workspace:v2'));
    assert.ok(saved);
    await page.goto(base);
    assert.ok(await page.getByText('Sample data').isVisible());
    async function checkLibrary() {
      const link = page.getByRole('link', {name: 'Knowledge Base'});
      const origin = new URL(base);
      if (origin.protocol === 'https:' && origin.port === '8452') {
        assert.ok(await link.isVisible());
        assert.equal(await link.getAttribute('href'), 'https://' + origin.hostname + ':8462/knowledge');
      } else assert.equal(await link.count(), 0);
    }
    await checkLibrary();
    await page.getByRole('link',{name:'Decision review'}).click();
    await checkLibrary();
    assert.match(await page.locator('#review').innerText(), /78,000/);
    await page.getByRole('link',{name:"Home"}).click();
    await page.getByRole('link',{name:'SEC Filing Analysis'}).click();
    assert.match(await page.locator('aside').first().innerText(), /Sample data.*this browser/);
    if (width === 390) {
      const question = page.locator('.fd-evidence h3').first();
      assert.ok(await question.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
      const notice = page.locator('.storage summary');
      await notice.press('Enter');
      assert.match(await page.locator('.storage').innerText(), /does not sync/);
      await notice.press('Enter');
    }
    assert.equal(await page.locator('#fi-count').innerText(),'0');
    await page.locator('#fi-detail [data-section="catalog"]').click();
    assert.match(await page.locator('[data-catalog-results]').innerText(), /Sample forecasting studio/);
    await page.locator('#fi-save').click();
    await page.reload();
    assert.equal(await page.locator('#fi-count').innerText(),'1');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const other = await browser.newPage();
    await other.goto(base + '/filing-desk.html');
    assert.equal(await other.locator('#fi-count').innerText(),'0');
    await other.close();
    if (width === 1280 && !studio) {
      const approved = readFileSync(receipt,'utf8').trim();
      assert.throws(() => promote(receipt,''));
      assert.throws(() => promote(receipt,broken));
      await checkVersion(version);
      // Deliberately introduce a bad page only in the disposable test project.
      replace(broken);
      await checkVersion('broken');
      assert.equal((await request(base)).status,404);
      promote(receipt,approved);
      await checkVersion(version);
      await page.goto(base);
      assert.ok(await page.getByText('Sample data').isVisible());
      await page.getByRole('link',{name:'SEC Filing Analysis'}).click();
      assert.equal(await page.locator('#fi-count').innerText(),'1');
    }
    await context.setOffline(true);
    await page.goto(file);
    assert.equal(await page.evaluate(() => localStorage.getItem('filing-desk:workspace:v2')),saved);
    assert.deepEqual(errors,[]);
    await context.close();
    console.log('Verified hosted sample and separate offline profile at',width);
  }
} finally {
  await browser.close();
}
