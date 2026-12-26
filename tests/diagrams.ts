import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';
import { blocks, diagramChange, replace, restoration } from '../src/notes/document.ts';
import { mermaid, presets, valid } from '../src/notes/codec.ts';

const special = { kind: 'Flow', labels: ['<button> & "yes" #35;', 'Review 🗒'] } as const;
const flow = mermaid({ ...special, labels: [...special.labels] }).replaceAll('\n', '\r\n');
const prefix = '\uFEFF--- \r\ntitle: Example\r\n---\r\n\uFEFF';
const raw = prefix + flow + '\r\n\r\n[[Link]]';
assert.deepEqual(blocks(raw)[0].attrs?.data, special);
assert.equal(blocks('~~~text\n' + flow + '\n~~~')[0].type, 'source');
assert.equal(blocks(flow.slice(0, -3))[0].type, 'source');
assert.equal(blocks(flow.replace('N0 -->', 'click N0 -->'))[0].type, 'source');
assert.equal(valid({ kind: 'Flow', labels: Array(7).fill('X') }), false);
assert.equal(valid({ kind: 'Flow', labels: ['x'.repeat(61), 'Y'] }), false);
const change = diagramChange(flow, { kind: 'Flow', labels: presets.Flow });
assert.equal(
  replace(raw, change),
  prefix + mermaid({ kind: 'Flow', labels: presets.Flow }).replaceAll('\n', '\r\n') + '\r\n\r\n[[Link]]'
);
assert.throws(() => replace(raw + '\n' + flow, change));
assert.equal(restoration('body', '---\ntitle: Other\n---\n---\nnew: header\n---'), null);
assert.deepEqual(restoration(prefix + 'Body', '---\ntitle: Old\n---\nOlder'), {
  before: '\uFEFFBody',
  after: 'Older',
});

export async function exerciseDiagrams(url: string, token: string, publish: () => Promise<unknown>) {
  const browser = process.env.TEST_WEBKIT
    ? await webkit.launch({ executablePath: webkit.executablePath() })
    : await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (const width of [1280, 320]) {
      const page = await browser.newPage({ viewport: { width, height: 840 }, hasTouch: width === 320 });
      const errors: string[] = [];
      page.setDefaultTimeout(7000);
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('request', (r) => {
        if (!r.url().startsWith(url + '/')) errors.push('External request');
      });
      page.on('console', (m) => {
        if (m.type() === 'error' && !m.text().includes('403')) errors.push(m.text().slice(0, 130));
      });
      const button = (name: string | RegExp) =>
        page.getByRole('button', { name, exact: typeof name === 'string' });
      const edit = button(/^Edit Decision diagram/);
      const history = async () => {
        await button('History').click();
        await page.getByText('Version 3 · Current').waitFor();
        await page.getByText('Attribution unavailable').waitFor();
        await button(/Version 2/).click();
        await page.getByText('Version 2 · Read only').waitFor();
        assert.equal(await page.locator('dialog .drawing').count(), 3);
        assert.equal(await page.locator('dialog button.drawing').count(), 0);
      };
      try {
        await page.goto(url + '/knowledge');
        await page.getByLabel('Knowledge Base token').fill(token);
        await button('Continue').click();
        await page.getByLabel('Search notes').fill('Software Factory');
        await button('Search').click();
        await button(/Software Factory.*Factory.md/).click();
        await edit.waitFor();
        assert.match(
          await page.locator('article').ariaSnapshot(),
          /Question Did QA pass.*Yes Code review.*No Fix and retest/
        );
        assert.equal(await page.locator('.drawing').count(), 3);
        assert.equal(await page.locator('article img, article a').count(), 0);
        assert.equal(await page.locator('[role=tab]').count(), 0);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.match((await edit.getAttribute('aria-label')) ?? '', /Yes Code review, No Fix and retest/);
        if (width === 320) await edit.tap();
        else {
          await edit.focus();
          await page.keyboard.press('Enter');
        }
        await page.getByLabel('Yes', { exact: true }).fill('Ignore this');
        await button('Cancel').click();
        assert.match(await edit.innerText(), /Code review/);
        await edit.click();
        await page.getByLabel('Yes', { exact: true }).fill('Manual review');
        await button('Apply to draft').click();
        await page.locator('summary').first().click();
        assert.match(await page.locator('article details pre').innerText(), /Manual review/);
        await history();
        assert.equal(await button('Restore this version').count(), 0);
        await button('Close').click();
        assert.match(await page.locator('article details pre').innerText(), /Manual review/);
        await button('Undo').click();
        await history();
        await button('Restore this version').click();
        await button('Cancel restore').click();
        await edit.waitFor();
        if (width === 320) {
          await history();
          await button('Restore this version').click();
          await page.getByLabel('Find supporting evidence').fill('regression checks');
          await button('Find evidence').click();
          await button(/sources\/Checks.md/).click();
          const confirm = button('Confirm restore');
          // Simulate a concurrent edit between preview and submission, then a revoked write grant.
          const path = '**/api/notes/*?view=markdown';
          await page.route(path, async (route) => {
            const response = await route.fetch(),
              json = await response.json();
            if (json.path === 'wiki/Factory.md') json.version++;
            await route.fulfill({ response, json });
          });
          await confirm.click();
          await page.getByText(/note or collection changed/).waitFor();
          await page.unroute(path);
          await page.route(
            '**/api/actions/save_notes',
            (route) => route.fulfill({ status: 403, json: { code: 'forbidden' } }),
            { times: 1 }
          );
          await confirm.click();
          await page.getByText(/credential cannot perform/).waitFor();
          await confirm.waitFor();
          await confirm.click();
          await page.getByText(/Publication status · queued/).waitFor();
          assert.equal(await page.getByText('Verified version 4').count(), 0);
          await publish();
          await button('Check publication').click();
          await page.getByText('Verified version 4').waitFor();
          await button('History').click();
          await page.getByText('Version 4 · Current').waitFor();
          await button(/Version 3/).waitFor();
          await button('Close').click();
        }
        await button('Sign out').click();
        assert.equal(await page.locator('article').count(), 0);
        assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
        assert.deepEqual(errors, []);
      } catch (e) {
        console.error(errors, (await page.locator('body').innerText()).slice(0, 550));
        throw e;
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}
