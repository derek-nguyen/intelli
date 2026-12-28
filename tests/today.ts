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

}

for (const width of [320, 390, 1280]) {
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
    assert.ok(priorities.y + priorities.height <= calendar.y);
    assert.equal(calendar.x, priorities.x);
    assert.ok(priorities.width <= 780);
    assert.deepEqual(await page.locator('main > section.group').evaluateAll(nodes => nodes.map(node => node.id)), ['priorities', 'calendar']);
    if (width <= 390) assert.ok(links.y >= agenda.y + agenda.height);
    else assert.ok(links.x + links.width <= agenda.x);
    assert.equal(await page.locator('#date').innerText(), 'Monday, January 5, 2026');
    assert.ok(await page.getByText('Sample data').isVisible());
    assert.equal((await page.locator('[aria-current="page"]').textContent())?.trim(), 'Home');
    assert.ok(await page.getByRole('heading', {level:1, name:'Home', exact:true}).isVisible());
    assert.ok(await page.getByRole('region', {name:/Needs attention/}).isVisible());
    assert.ok(await page.getByRole('region', {name:/Upcoming/}).isVisible());
    assert.deepEqual(await page.locator('.count').allTextContents(), ['3', '2']);
    assert.deepEqual(await page.locator('#priorities .rank').allTextContents(), ['1', '2', '3']);
    assert.equal(await page.locator('#priorities ol:first-of-type .item b').innerText(), 'Prepare for the buyer interview');
    assert.equal(await page.locator('#priorities h3').innerText(), 'Other work');
    assert.equal(await page.locator('#priorities h3 + ol').getAttribute('start'), '2');
    assert.equal(await page.locator('#priorities h3 + ol .item').count(), 2);
    assert.equal(await page.locator('#calendar ul .session').count(), 2);
    assert.match(await page.locator('#priorities .source').innerText(), /Tasks · Refreshed 9:00 AM/);
    assert.deepEqual(await page.locator('main .group .source').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-state'))), ['current', 'current']);
    assert.ok(await page.locator('.workspace-nav a[href]').evaluateAll(nodes => nodes.every(node => node.getBoundingClientRect().height >= 44)));
    assert.deepEqual(await page.locator('.session time').allTextContents(), ['10:00 AM', '2:00 PM']);
    assert.deepEqual(await page.locator('.item b').allTextContents(), ['Prepare for the buyer interview',
      'Review the ownership income gap','Prepare a demand forecast']);
    assert.match(await page.locator('#calendar .source').innerText(), /Calendar · Refreshed 9:00 AM/);
    const notes = page.getByRole('button', {name: 'Open interview notes'});
    const week = page.getByRole('button', {name: 'View week'});
    const dialog = page.getByRole('dialog');
    assert.ok(await page.getByText('Spreadsheet reconciliation takes two hours.', {exact:true}).first().isVisible());
    await notes.press('Enter');
    assert.equal(await dialog.isVisible(), true);
    assert.match(await dialog.innerText(), /Buyer interview notes/);
    await layout();
    await page.keyboard.press('Escape');
    assert.ok(await notes.evaluate(el => el === document.activeElement));
    await week.click();
    assert.deepEqual(await dialog.locator('strong').allTextContents(),
      ['Morning planning', 'Buyer interview', 'Forecasting workshop', 'Portfolio review']);
    await layout();
    await dialog.getByRole('button', {name:'Close'}).click();
    assert.ok(await week.evaluate(el => el === document.activeElement));
    assert.deepEqual(await page.locator('.session time').allTextContents(), ['10:00 AM', '2:00 PM']);
    // Local Sunday. The Monday event belongs to next week.
    await page.clock.setFixedTime(new Date('2026-01-03T19:00:00Z'));
    await page.reload();
    await week.click();
    assert.deepEqual(await dialog.locator('strong').allTextContents(),
      ['Morning planning', 'Buyer interview', 'Forecasting workshop']);
    await page.keyboard.press('Escape');
    await page.clock.setFixedTime(new Date('2026-01-05T03:00:00Z'));
    await page.reload();
    assert.match(await page.locator('#calendar .message').innerText(), /No upcoming events today/);
    assert.deepEqual(await page.locator('.count').allTextContents(), ['3', '']);
    assert.equal(await page.locator('#calendar .source').getAttribute('data-state'), 'empty');
    assert.equal(await page.locator('#priorities .source').getAttribute('data-state'), 'current');
    assert.equal(await page.locator('#priorities .item').count(), 3);
    assert.equal(await page.locator('#calendar .session').count(), 0);
    await page.locator('.item b').first().evaluate(el => el.textContent = 'LongLabel'.repeat(20));
    await layout();
    await page.getByRole('link',{name:'Decision review'}).click();
    assert.equal(await page.locator('[aria-current="page"] b').textContent(), 'Decision review');
    for (const [index, expected] of [/No work sample/,/Delivered in 7 hours/,/Pause the service/].entries()) {
      await page.locator('select').selectOption({index});
      assert.match(await page.locator('#review').innerText(), expected);
      const gaps = page.locator('.income-gaps span');
      assert.ok(await gaps.count() > 0);
      if (width <= 390) {
        assert.ok(await page.locator('.income-gaps').evaluateAll(rows => rows.every(row =>
          row.children[0].getBoundingClientRect().bottom <= row.children[1].getBoundingClientRect().top
        )), 'Stack ownership above total consistently on phones');
      }
      assert.ok(await gaps.evaluateAll(nodes => nodes.every(node => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return range.getClientRects().length === 1;
      })), 'Each income amount stays with its label and qualifier');
      await page.locator('summary').nth(1).click();
      assert.match(await page.locator('#review').innerText(), /70,000/);
      await layout();
      if (index === 0) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await capture(page, 'review');
      }
    }
    assert.equal(await page.locator('#review').getAttribute('aria-live'), 'polite');
    assert.ok(await page.locator('#day, #review summary').evaluateAll(nodes => nodes.every(node => node.getBoundingClientRect().height >= 44)));
    await page.getByRole('link',{name:'Home', exact:true}).click();
    await page.waitForURL(url('today'));
    await page.getByRole('heading', {name:'Home', exact:true}).waitFor();
    await page.keyboard.press('Tab');
    assert.ok(await page.getByRole('link', {name:/SEC Filing Analysis.*Market research/})
      .evaluate(link => link === document.activeElement));
    await page.keyboard.press('Enter');
    await page.waitForURL(url('filing-desk'));
    assert.equal(await page.locator('#fi-count').innerText(), '1');
    assert.equal(await page.evaluate(() => localStorage.getItem('filing-desk:workspace:v2')), saved);
    assert.deepEqual(issues, []);
  });
}
