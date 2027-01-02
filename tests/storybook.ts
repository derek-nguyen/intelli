import { capture } from './visual.ts';
import type { Browser } from 'playwright-core';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = new URL('../dist/storybook/', import.meta.url);
let browser: Browser;
before(async () => { browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH}); });
after(async () => { await browser?.close(); });

for (const width of [320, 1280]) {
  test('production components in Storybook at ' + width, async t => {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    t.after(() => page.close());
    page.setDefaultTimeout(6000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    // Serve only this build in the browser, without opening a network listener.
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      const file = new URL('.' + url.pathname, root);
      if (url.origin !== 'http://storybook.test' || !file.href.startsWith(root.href)) return route.abort();
      return route.fulfill({ path: fileURLToPath(file) });
    });
    async function story(id: string, selector: string) {
      await page.goto('http://storybook.test/iframe.html?viewMode=story&id=' + id);
      await page.locator(selector).first().waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id);
    }
    async function checkGroupHeading() {
      const heading = page.locator('.goals .group .heading h2').first();
      const box = await heading.boundingBox();
      assert.ok(box && box.height < 94, 'A wrapped heading must not reserve an entire column');
    }
    await story('foundations--design-guide', 'iframe');
    const guide = page.frameLocator('iframe');
    await guide.locator('#core .swatch').first().waitFor();
    assert.equal(await guide.locator('#core .swatch').count(), 6);
    await guide.locator('#goal-state').selectOption('pending');
    assert.ok(await guide.locator('#goal-compare').isVisible());
    await guide.getByRole('button', { name: /^Decision Edit/ }).click();
    const branch = guide.getByLabel('Yes', { exact: true });
    await branch.fill('Fix and retest including regression checks');
    assert.ok(await branch.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1));
    await branch.fill('Review');
    await guide.getByRole('button', { name: 'Apply to draft' }).click();
    await guide.getByRole('button', { name: 'Undo' }).click();
    await guide.locator('#fi-scan').selectOption('operations');
    assert.equal(await guide.locator('#fi-picker option').count(), 1);
    await story('workspaces-settings--access-review', '.agent');
    await page.getByLabel('Example state').selectOption('failed');
    await page.getByRole('button', {name:'Retry'}).click();
    assert.equal(await page.locator('.agent').count(), 2);
    await story('knowledge-base-note-row--browse', '.note-entry mark');
    const favorite = page.getByRole('button',{name:'Favorite Research journal'});
    await favorite.press('Enter');
    assert.equal(await favorite.getAttribute('aria-pressed'),'true');
    await page.getByRole('button',{name:'Toggle wiki'}).click();
    assert.equal(await page.locator('.collections ul ul').count(),0);
    await story('filing-desk-navigation--inbox', '#fi-scan');
    await page.locator('[data-view="saved"]').press('Enter');
    assert.equal(await page.locator('#fi-queue-title').textContent(), 'Shortlist');
    assert.equal(await page.locator('#fi-picker option').count(), 1);
    await page.locator('#fi-source-toggle').click();
    assert.ok(await page.locator('#fi-sources').isVisible());
    for (const shape of ['flow', 'decision', 'hierarchy'])
      await story('components-diagram--' + shape, 'button.drawing');
    for (const [state, selector] of Object.entries({
      'sign-in':'input[type=password]', loading:'[role=status]', empty:'#requests',
      unavailable:'[role=alert]', saved:'.measurement', pending:'.request', conflict:'.request [role=alert]'
    })) {
      await story('workspaces-goals--'+state, selector);
      if (state === 'saved') { await checkGroupHeading(); await capture(page, 'goals'); }
    }
    for (const [state, selector] of Object.entries({
      'sign-in':'input[type=password]', loading:'[role=status]', empty:'#projects', unassigned:'.assignments',
      unavailable:'[role=alert]', saved:'.due', conflict:'[role=alert]', week:'[data-due=overdue]', pending:'.request'
    })) {
      await story('workspaces-areas--'+state, selector);
      if (state === 'saved') { await checkGroupHeading(); await capture(page, 'areas'); }
      if (state === 'week') {
        const dates = page.locator('#work h2 time');
        assert.deepEqual(await dates.allTextContents(), ['2026-01-05', '2026-01-11']);
        assert.ok(await dates.evaluateAll(nodes => nodes.every(node => node.getClientRects().length === 1)));
      }
    }
    await page.getByRole('button',{name:'Today',exact:true}).focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement?.textContent), 'Week');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement?.tagName), 'SELECT');
    assert.match(await page.locator('.compare').innerText(), /Business[\s\S]*Finance/);
    const view = await page.getByRole('button',{name:'View',exact:true}).boundingBox();
    assert.ok(view && view.height >= (width === 320 ? 44 : 40));
    await story('workspaces--daily-briefing', '.session');
    assert.deepEqual(await page.locator('.count').allTextContents(), ['3', '2']);
    await page.getByRole('link', {name:'Decision review'}).click();
    assert.match(page.url(), /workspaces--daily-briefing/);
    await story('workspaces--after-interview', '.elapsed');
    assert.match(await page.locator('.session:has(.next-event)').innerText(), /Forecasting workshop/);
    await story('workspaces--priorities-unavailable', '#priorities .message');
    assert.equal(await page.getByRole('button', {name:'Open interview notes'}).count(), 0);
    assert.ok(await page.getByRole('button', {name:'View week'}).isVisible());
    await story('workspaces--calendar-unavailable', '#calendar .message');
    assert.match(await page.locator('#calendar').innerText(), /unavailable/);
    assert.deepEqual(await page.locator('.count').allTextContents(), ['3', '']);
    assert.equal(await page.locator('.item').count(), 3);
    assert.equal(await page.getByRole('button', {name:'View week'}).count(), 0);
    assert.ok(await page.getByRole('button', {name:'Open interview notes'}).isVisible());
    await story('workspaces--empty-calendar-and-outdated-tasks', '#priorities .message');
    assert.match(await page.locator('#calendar').innerText(), /No upcoming events today/);
    assert.match(await page.locator('#priorities .message').innerText(), /Outdated/);
    assert.match(await page.locator('#priorities .source').innerText(), /1\/4\/2026/);
    assert.equal(await page.locator('.item').count(), 0);
    assert.equal(await page.getByText('Spreadsheet reconciliation takes two hours.').count(), 0);
    assert.equal(await page.getByRole('button', {name:'Open interview notes'}).count(), 0);
    await page.getByRole('button', {name:'View week'}).click();
    assert.match(await page.getByRole('dialog').innerText(), /No events this week/);
    await page.keyboard.press('Escape');
    assert.deepEqual(await page.locator('.count').allTextContents(), ['', '']);
    for (const [id, state, text] of [
      ['schedule', 'current', 'Buyer interview'], ['priorities', 'current', 'Prepare for the buyer interview'],
      ['empty-priorities', 'empty', 'No priorities'], ['empty-schedule', 'empty', 'No upcoming events'],
      ['outdated', 'outdated', 'Outdated'], ['unavailable', 'unavailable', 'Calendar unavailable'],
      ['malformed', 'unavailable', 'Calendar unavailable'],
    ]) {
      await story('components-agenda--' + id, '.source');
      assert.equal(await page.locator('.source').getAttribute('data-state'), state, id);
      assert.ok((await page.locator('.group').innerText()).includes(text), id);
    }
    await story('components-decision-panel--evidence', 'summary');
    await page.locator('summary').click();
    assert.match(await page.locator('.panel').innerText(), /three hours longer/);
    await story('workspaces--studio-review', 'select');
    await page.locator('select').selectOption({index: 2});
    await page.getByText(/Pause the service/).first().waitFor();
    assert.deepEqual(errors, []);
  });
}
