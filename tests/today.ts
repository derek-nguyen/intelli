import { capture } from './visual.ts';
import type { Browser } from 'playwright-core';
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';

const url = (name: string) => new URL('../' + name + '.html', import.meta.url).href;
let browser: Browser;
before(async () => { browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH}); });
after(async () => { await browser?.close(); });

for (const width of [320, 1280]) {
  test('offline design guide at ' + width, async t => {
    const page = await browser.newPage({viewport:{width, height:900}, offline:true});
    t.after(() => page.close());
    const issues: string[] = [];
    page.on('pageerror', e => issues.push(e.message));
    page.on('request', req => { if (!req.url().startsWith('file:')) issues.push(req.url()); });
    await page.goto(url('doc/design/system'));
    assert.equal(await page.locator('h1').evaluate(el => getComputedStyle(el).fontSize), width === 320 ? '22px' : '24px');
    const colors = await page.locator('#tokens .ruler > small').allTextContents();
    assert.ok(colors.includes('#01639A'));
    await capture(page, 'guide');
    await page.getByLabel('Area view').selectOption('pending');
    assert.ok(await page.locator('#area-compare').isVisible());
    await page.getByRole('button', {name:'Week',exact:true}).press('Enter');
    assert.match(await page.locator('#area-range').innerText(), /2026-01-11/);
    assert.ok(colors.length && colors.every(hex => /^#[A-F0-9]{6}$/.test(hex)));
    await page.getByRole('link', {name:'Agenda'}).click();
    await page.locator('#agenda summary').click();
    for (const [state, expected] of Object.entries({
      empty:'No upcoming events', outdated:'Outdated source', unavailable:'Calendar unavailable', current:'Buyer interview'
    })) {
      await page.getByLabel('Calendar state').selectOption(state);
      assert.equal(await page.locator('#calendar .source').getAttribute('data-state'), state);
      assert.ok((await page.locator('#calendar').innerText()).includes(expected));
      assert.ok((await page.locator('#agenda pre').innerText()).includes(expected));
      assert.equal(await page.locator('#tasks .item').count(), 2);
    }
    await page.locator('.item b').first().evaluate(el => el.textContent = 'LongLabel'.repeat(20));
    await page.locator('details').evaluateAll(nodes => nodes.forEach(node => { if (node instanceof HTMLDetailsElement) node.open = true; }));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(issues, []);
  });

  test('offline briefing and review at ' + width, async t => {
    const context = await browser.newContext({viewport:{width, height:900}, offline:true, timezoneId:'Pacific/Kiritimati'});
    t.after(() => context.close());
    const page = await context.newPage();
    page.setDefaultTimeout(4000);
    const issues: string[] = [];
    page.on('pageerror', e => issues.push(e.message));
    page.on('request', req => { if (!req.url().startsWith('file:')) issues.push(req.url()); });
    await page.addInitScript(() => {
      if (!location.pathname.endsWith('filing-desk.html')) {
        for (const key of ['setItem','removeItem','clear']) Storage.prototype[key] = () => { throw Error('Unexpected storage write'); };
      }
    });
    await page.clock.setFixedTime(new Date('2026-01-04T19:00:00Z'));
    await page.goto(url('filing-desk'));
    await page.locator('#fi-save').click();
    const saved = await page.evaluate(() => localStorage.getItem('filing-desk:workspace:v2'));
    assert.ok(saved);
    await page.goto(url('today'));
    assert.equal(await page.locator('#workspace, #projects, #suggestions, input[type=password]').count(), 0);
    const layout = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await layout();
    await capture(page, 'today');
    const agenda = await page.locator('main').boundingBox();
    const links = await page.getByRole('navigation', {name:'Workspaces'}).boundingBox();
    const calendar = await page.locator('#calendar').boundingBox();
    const priorities = await page.locator('#priorities').boundingBox();
    assert.ok(calendar && priorities && links && agenda);
    assert.ok(calendar.y + calendar.height <= priorities.y);
    assert.equal(calendar.x, priorities.x);
    if (width === 320) assert.ok(links.y >= agenda.y + agenda.height);
    else assert.ok(links.x + links.width <= agenda.x);
    assert.equal(await page.locator('#date').innerText(), 'Monday, January 5, 2026');
    assert.ok(await page.getByText('Sample data').isVisible());
    assert.equal(await page.locator('[aria-current="page"]').getAttribute('aria-label'), 'Today');
    assert.deepEqual(await page.locator('.count').allTextContents(), ['2', '3']);
    assert.deepEqual(await page.locator('.session time').allTextContents(), ['10:00 AM', '2:00 PM']);
    assert.deepEqual(await page.locator('.item b').allTextContents(), ['Interview a potential buyer',
      'Review the ownership income gap','Prepare a demand forecast']);
    assert.match(await page.locator('#calendar .source').innerText(), /Calendar · Refreshed 9:00 AM/);
    await page.clock.setFixedTime(new Date('2026-01-05T03:00:00Z'));
    await page.reload();
    assert.match(await page.locator('#calendar .message').innerText(), /No upcoming events today/);
    assert.deepEqual(await page.locator('.count').allTextContents(), ['', '3']);
    await page.getByRole('link',{name:'Decision review'}).click();
    assert.equal(await page.locator('[aria-current="page"]').getAttribute('aria-label'), 'Decision review');
    for (const [index, expected] of [/No work sample/,/Delivered in 7 hours/,/Pause the service/].entries()) {
      await page.locator('select').selectOption({index});
      assert.match(await page.locator('#review').innerText(), expected);
      await page.locator('summary').nth(1).click();
      assert.match(await page.locator('#review').innerText(), /70,000/);
      await layout();
      if (index === 0) await capture(page, 'review');
    }
    await page.getByRole('link',{name:/Today/}).click();
    await page.getByRole('heading', {name:'Today', exact:true}).waitFor();
    await page.keyboard.press('Tab');
    assert.equal(await page.locator(':focus').getAttribute('aria-label'), 'SEC Filing Analysis');
    await page.keyboard.press('Enter');
    await page.waitForURL(url('filing-desk'));
    assert.equal(await page.locator('#fi-count').innerText(), '1');
    assert.equal(await page.evaluate(() => localStorage.getItem('filing-desk:workspace:v2')), saved);
    assert.deepEqual(issues, []);
  });
}
