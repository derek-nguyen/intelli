import { capture } from './visual.ts';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';
import { blocks, diagramChange, replace, restoration } from '../src/ui/knowledge/document.ts';
import { mermaid, presets, valid } from '../src/ui/knowledge/codec.ts';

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

const currentHeader = '\uFEFF---\r\ntitle: Current plan\r\naliases: [Current draft]\r\n---\r\n';
const historicalHeader = '---\ntitle: Previous plan\naliases: [Archived draft]\n---\n';
const historicalBody = flow + '\n\n[[Review notes]]\n\n計画 🗒 — literal $&\n';
const currentNote = currentHeader + 'Superseded body';
const historicalNote = historicalHeader + historicalBody;
const restoreChange = restoration(currentNote, historicalNote);
assert.ok(restoreChange);
assert.equal(replace(currentNote, restoreChange), currentHeader + historicalBody);
assert.equal(restoration(currentHeader + historicalBody, historicalNote), null);

assert.equal(restoration('a'.repeat(18000), 'b'.repeat(18000)), null);
assert.equal(restoration('🗒'.repeat(4200), '🚢'.repeat(4200)), null);
assert.ok(restoration('a'.repeat(15000), 'b'.repeat(15000)));

export async function exerciseDiagrams(url: string, token: string, publish: () => Promise<unknown>) {
  const browser = process.env.TEST_WEBKIT
    ? await webkit.launch({ executablePath: webkit.executablePath() })
    : await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    // Keep the synthetic clock and landing routes out of the existing reader captures.
    for (const journey of ['landing', 'desktop', 'phone'] as const) {
      const width = journey === 'desktop' ? 1280 : 320;
      const page = await browser.newPage({ viewport: { width, height: 840 }, hasTouch: width === 320 });
      const errors: string[] = [];
      page.setDefaultTimeout(7000);
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('request', (r) => {
        if (!r.url().startsWith(url + '/')) errors.push('External request');
      });
      page.on('console', (m) => {
        if (m.type() === 'error' && !/401|403/.test(m.text())) errors.push(m.text().slice(0, 130));
      });
      const button = (name: string | RegExp) =>
        page.getByRole('button', { name, exact: typeof name === 'string' });
      const edit = button(/^Decision Edit Did QA pass/);
      async function checkSearch(label: string, submit: string) {
        const input = page.getByLabel(label, { exact: true });
        await input.waitFor();
        const measurement = await input.evaluate(async (element) => {
          if (!(element instanceof HTMLInputElement)) throw Error('Expected a search input');
          await document.fonts.ready;
          const style = getComputedStyle(element);
          const placeholder = getComputedStyle(element, '::placeholder');
          const probe = document.createElement('span');
          Object.assign(probe.style, {
            position: 'fixed',
            visibility: 'hidden',
            whiteSpace: 'pre',
            fontFamily: placeholder.fontFamily,
            fontSize: placeholder.fontSize,
            fontStyle: placeholder.fontStyle,
            fontWeight: placeholder.fontWeight,
            fontStretch: placeholder.fontStretch,
            letterSpacing: placeholder.letterSpacing,
            wordSpacing: placeholder.wordSpacing,
            textTransform: placeholder.textTransform,
          });
          probe.textContent = element.placeholder;
          document.body.append(probe);
          const text = probe.getBoundingClientRect().width;
          probe.remove();
          const rect = element.getBoundingClientRect();
          const content = rect.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
            - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth);
          return {
            text,
            content,
            nonempty: element.placeholder.trim().length > 0,
            inside: rect.left >= 0 && rect.right <= innerWidth && rect.height >= 44,
            overflow: document.documentElement.scrollWidth > innerWidth,
          };
        });
        assert.ok(measurement.nonempty && measurement.text > 0, `${label}: missing placeholder`);
        assert.ok(measurement.text <= measurement.content, `${label}: ${JSON.stringify(measurement)}`);
        assert.ok(measurement.inside && !measurement.overflow, `${label}: field overflow`);
        const action = button(submit);
        assert.ok(await action.isVisible(), `${submit}: hidden submit`);
        assert.ok(await action.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          return rect.left >= 0 && rect.right <= innerWidth && rect.width >= 44 && rect.height >= 44;
        }), `${submit}: submit outside the available width`);
      }
      async function checkReview() {
        const heading = page.getByRole('heading', { name: /Restore version 2/ });
        await heading.waitFor();
        // Do not scroll or use an action that scrolls before checking the app's focus transition.
        await page.waitForFunction(() => {
          const title = document.querySelector('#publish h2');
          if (!title || document.activeElement !== title) return false;
          const rect = title.getBoundingClientRect();
          return rect.top >= 0 && rect.bottom <= innerHeight && rect.height > 0;
        });
        assert.ok(await heading.evaluate((element) => document.activeElement === element));
        await page.getByText(/Supporting note required/).waitFor();
        const consequence = page.getByText(/Properties and all previous versions stay available/);
        await consequence.waitFor();
        assert.match(await consequence.innerText(), /This replaces the note body/);
        assert.ok(await consequence.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          return rect.height > 0 && rect.top >= 0 && rect.bottom <= innerHeight;
        }), 'Restore consequence must be in view without test-assisted scrolling');
        assert.ok(await button('Confirm restore').isDisabled());
        if (width !== 320) return;
        await checkSearch('Find supporting evidence', 'Find evidence');
        const [cancel, confirm] = await Promise.all(
          ['Cancel restore', 'Confirm restore'].map((name) => button(name).boundingBox())
        );
        assert.ok(cancel && confirm, 'Both restore controls must be visible');
        for (const rect of [cancel, confirm]) {
          assert.ok(rect.width >= 44 && rect.height >= 44, 'Restore target below 44px');
          assert.ok(rect.x >= 0 && rect.x + rect.width <= (page.viewportSize()?.width ?? 0));
        }
        assert.ok(cancel.x + cancel.width <= confirm.x, 'Restore actions overlap');
        assert.ok(Math.abs(cancel.y - confirm.y) <= 1, 'Restore actions have staggered tops');
        assert.ok(Math.abs(cancel.width - confirm.width) <= 1, 'Restore action widths differ');
        assert.ok(Math.abs(cancel.height - confirm.height) <= 1, 'Restore action heights differ');
        assert.ok(
          Math.abs(cancel.y + cancel.height - (confirm.y + confirm.height)) <= 1,
          'Restore actions have staggered bottoms'
        );
      }
      let firstHistory = true;
      const history = async (keyboard = false) => {
        if (keyboard) {
          await button('History').focus();
          await page.keyboard.press('Enter');
        } else await button('History').click();
        await page.getByText('Version 3 · Current').waitFor();
        await page.getByText('Attribution unavailable').waitFor();
        if (firstHistory) await capture(page, 'history');
        firstHistory = false;
        if (keyboard) {
          await button(/Version 2/).focus();
          await page.keyboard.press('Enter');
        } else await button(/Version 2/).click();
        await page.getByText('Version 2 · Read only').waitFor();
        assert.equal(await page.locator('dialog .drawing').count(), 3);
        assert.equal(await page.locator('dialog button.drawing').count(), 0);
      };
      async function unlock() {
        await page.getByText('Session locked').waitFor();
        assert.equal(await page.locator('article,dialog,.sheet').count(), 0);
        await page.getByLabel('Original credential').fill('wrong');
        await button('Resume draft').click();
        await page.getByText(/Use the original credential/).waitFor();
        assert.equal(await page.locator('article').count(), 0);
        await page.getByLabel('Original credential').fill(token);
        await button('Resume draft').click();
        await page.locator('article').waitFor();
      }
      const recorded = '2025-01-02T03:04:05Z';
      const items = Array.from({ length: 20 }, (_, index) => ({
        id: `recent-${index}`,
        title: index === 0 || index === 19 ? 'Plan' : `Example ${index}`,
        path: index === 0 ? 'Drafts/Plan.md' : index === 19 ? 'Archive/Plan.md' : `Drafts/Example-${index}.md`,
        recorded,
      }));
      let recentReads = 0;
      let recentItems = items;
      let landingStep = 'entry';
      await page.route('**/api/recent-notes', (route) => {
        recentReads++;
        const landing = journey === 'landing';
        // An unreadable successful response exercises the failure path without a browser HTTP error.
        if (landing && recentReads === 2)
          return route.fulfill({ status: 200, contentType: 'application/json', body: '{' });
        return route.fulfill({
          json: { items: recentItems, snapshot: `synthetic-${recentReads}`, checkedAt: recorded,
            stale: landing && recentReads === 1 },
        });
      });
      async function checkLanding() {
        const field = page.getByLabel('Search notes', { exact: true });
        const archive = button(/Plan.*Archive\/Plan.md/);
        const warning = page.locator('.landing [role="alert"]');
        await page.getByText(/Recent notes are out of date/).waitFor();
        assert.equal(recentReads, 1);
        assert.equal(await page.locator('.landing li').count(), 0);
        assert.equal(await warning.locator('time').getAttribute('datetime'), recorded);
        const lastCheck = await warning.locator('time').innerText();
        assert.ok(lastCheck.trim().length > 0);
        assert.ok(await field.isEnabled());
        assert.ok(await field.evaluate((element) => element !== document.activeElement));
        landingStep = 'stale metadata retry';
        await button('Retry').click();
        await page.getByText(/Couldn’t load recent notes/).waitFor();
        assert.equal(recentReads, 2);
        assert.equal(await page.locator('.landing li').count(), 0);
        assert.equal(await warning.locator('time').getAttribute('datetime'), recorded);
        assert.equal(await warning.locator('time').innerText(), lastCheck);
        assert.ok(await field.isEnabled());
        landingStep = 'failed metadata retry';
        await button('Retry').click();
        await archive.waitFor();
        assert.equal(recentReads, 3);
        assert.equal(await warning.count(), 0);
        assert.equal(await page.locator('.landing li').count(), 20);
        assert.ok(await field.evaluate((element) => element !== document.activeElement));
        assert.equal(await archive.locator('time').getAttribute('datetime'), recorded);
        await page.route('**/api/notes/recent-19?view=markdown', (route) => route.fulfill({
          json: { ...items[19], markdown: 'Archived plan body', version: 1, revision: 'synthetic',
            stale: false, conflicting: false, nextCursor: null },
        }));
        landingStep = 'recent note open and return';
        await archive.scrollIntoViewIfNeeded();
        const top = await archive.evaluate((element) => element.getBoundingClientRect().top);
        await archive.getByText('Archive/Plan.md').click();
        await page.getByRole('group', { name: 'Note content' }).getByText('Archived plan body').waitFor();
        await button('All notes').click();
        await archive.waitFor();
        assert.equal(recentReads, 4);
        assert.ok(await archive.evaluate((element) => element === document.activeElement));
        assert.ok(Math.abs(await archive.evaluate((element) => element.getBoundingClientRect().top) - top) < 3);

        landingStep = 'return after the viewport shrinks';
        const middle = button(/Example 8.*Example-8.md/);
        await page.route('**/api/notes/recent-8?view=markdown', (route) => route.fulfill({
          json: { ...items[8], markdown: 'Middle note', version: 1, revision: 'synthetic',
            stale: false, conflicting: false, nextCursor: null },
        }), { times: 1 });
        await middle.evaluate((el) => el.scrollIntoView({ block: 'end' }));
        assert.ok(await middle.evaluate((el) => el.getBoundingClientRect().top > 420));
        await middle.press('Enter');
        await button('All notes').waitFor();
        await page.setViewportSize({ width, height: 420 });
        await button('All notes').press('Enter');
        await middle.waitFor();
        assert.ok(await middle.evaluate((el) => {
          const bounds = el.getBoundingClientRect();
          return el === document.activeElement && bounds.top >= 0 && bounds.bottom <= innerHeight + 1;
        }), 'The original note must be visible in the shorter viewport');
        await page.setViewportSize({ width, height: 840 });

        const requests: string[] = [];
        const pattern = /\/api\/notes\?query=/;
        let release!: () => void;
        const held = new Promise<void>((resolve) => { release = resolve; });
        let started!: () => void;
        const intercepted = new Promise<void>((resolve) => { started = resolve; });
        let finished!: () => void;
        const delivered = new Promise<void>((resolve) => { finished = resolve; });
        await page.route(pattern, async (route) => {
          const params = new URL(route.request().url()).searchParams;
          const query = params.get('query') ?? '';
          requests.push(query);
          assert.equal(params.get('scope'), 'all');
          if (query === 'Delayed') {
            started();
            await held;
          }
          try {
            await route.fulfill({ json: {
              items: [{ ...items[19], title: 'Verified plan' }, { ...items[19], title: 'Duplicate' }],
              stale: false, status: 'ok', nextCursor: null,
            } });
          } finally {
            if (query === 'Delayed') finished();
          }
        });
        landingStep = 'phone search layout';
        const now = await page.evaluate(() => Date.now());
        await page.clock.pauseAt(new Date(now + 10000));
        for (const phoneWidth of [320, 390]) {
          await page.setViewportSize({ width: phoneWidth, height: 840 });
          await checkSearch('Search notes', 'Search');
          for (const value of ['', 'Archive']) {
            await field.fill(value);
            const [inputBox, searchBox] = await Promise.all([
              field.boundingBox(), button('Search').boundingBox(),
            ]);
            assert.ok(inputBox && searchBox, `${phoneWidth}px: missing search controls`);
            assert.ok(Math.abs(inputBox.y - searchBox.y) <= 1, `${phoneWidth}px: Search must remain inline`);
            assert.ok(inputBox.x + inputBox.width <= searchBox.x, `${phoneWidth}px: overlapping search controls`);
            for (const box of [inputBox, searchBox]) {
              assert.ok(box.width >= 44 && box.height >= 44, `${phoneWidth}px: search target below 44px`);
              assert.ok(box.x >= 0 && box.x + box.width <= phoneWidth, `${phoneWidth}px: search control overflow`);
            }
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            const clear = button('Clear search');
            if (!value) {
              assert.equal(await clear.count(), 0);
              continue;
            }
            const clearBox = await clear.boundingBox();
            assert.ok(clearBox && clearBox.width >= 44 && clearBox.height >= 44, `${phoneWidth}px: Clear target below 44px`);
            assert.ok(clearBox.x >= inputBox.x && clearBox.x + clearBox.width <= inputBox.x + inputBox.width);
            assert.ok(clearBox.y >= inputBox.y && clearBox.y + clearBox.height <= inputBox.y + inputBox.height + 1);
            const reserved = await field.evaluate((element) => parseFloat(getComputedStyle(element).paddingRight));
            assert.ok(reserved >= clearBox.width, `${phoneWidth}px: Clear overlaps the query text area`);
            await clear.click();
            assert.equal(await field.inputValue(), '');
            assert.ok(await field.evaluate((element) => element === document.activeElement));
          }
        }
        await page.setViewportSize({ width, height: 840 });
        assert.deepEqual(requests, []);
        landingStep = 'suppress search during text composition';
        const composedQuery = '計画';
        await field.focus();
        await field.evaluate((element) => {
          element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
        });
        await field.fill('けいかく');
        await field.press('Enter');
        await page.clock.runFor(500);
        assert.deepEqual(requests, [], 'Unfinished composition must not submit a search');

        landingStep = 'debounce search from composition end';
        await field.fill(composedQuery);
        await field.evaluate((element, data) => {
          element.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data }));
        }, composedQuery);
        await page.clock.runFor(299);
        assert.deepEqual(requests, [], 'Composition end must start a full 300 ms debounce');
        await page.clock.runFor(1);
        await button(/Verified plan/).waitFor();
        assert.deepEqual(requests, [composedQuery], 'Only the committed text should be submitted');
        await page.clock.runFor(500);
        assert.deepEqual(requests, [composedQuery], 'Composition must not schedule a duplicate search');
        await button('Clear search').click();
        assert.equal(await field.inputValue(), '');
        await page.getByRole('heading', { name: 'Recent notes' }).waitFor();
        requests.length = 0;

        landingStep = 'immediate matches and debounce';
        await field.fill('Arc');
        await field.fill('aRchive');
        await page.getByRole('heading', { name: 'Recent matches' }).waitFor();
        await page.getByText('Searching all notes…').waitFor();
        assert.equal(await page.locator('.landing li').count(), 1);
        assert.ok(await archive.isVisible());
        await page.clock.runFor(299);
        assert.deepEqual(requests, []);
        await page.clock.runFor(1);
        await button(/Verified plan/).waitFor();
        assert.equal(await button(/Duplicate/).count(), 0);
        assert.deepEqual(requests, ['aRchive']);
        landingStep = 'explicit Enter submission';
        await field.fill('Enter');
        await field.press('Enter');
        await button(/Verified plan/).waitFor();
        await page.clock.runFor(350);
        assert.deepEqual(requests, ['aRchive', 'Enter']);
        landingStep = 'explicit Search submission and delayed clear';
        await field.fill('Delayed');
        const delayedRequest = page.waitForRequest(pattern);
        await button('Search').click();
        await delayedRequest;
        await intercepted;
        assert.deepEqual(requests, ['aRchive', 'Enter', 'Delayed']);
        await field.press('Enter');
        await page.clock.runFor(350);
        assert.deepEqual(requests, ['aRchive', 'Enter', 'Delayed']);
        await button('Clear search').click();
        assert.equal(await field.inputValue(), '');
        assert.ok(await field.evaluate((element) => element === document.activeElement));
        release();
        await delivered;
        await page.clock.runFor(350);
        await page.clock.resume();
        await page.getByRole('heading', { name: 'Recent notes' }).waitFor();
        assert.equal(await page.locator('.landing li').count(), 20);
        assert.equal(await button(/Verified plan/).count(), 0);
        assert.deepEqual(requests, ['aRchive', 'Enter', 'Delayed']);
        await page.unroute(pattern);

        landingStep = 'keyboard choice while returning results are pending';
        const drafts = button(/Plan.*Drafts\/Plan.md/);
        const results = page.getByRole('heading', { name: 'Search results' });
        await field.fill('Plan');
        await page.route(pattern, (route) => route.fulfill({ json: { items: [items[19], items[0]] } }));
        await field.press('Enter');
        await results.waitFor();
        for (const focus of ['row', 'field', 'removed', 'untouched']) {
          await archive.click();
          let resume!: () => void;
          const paused = new Promise<void>((resolve) => { resume = resolve; });
          await page.route(pattern, async (route) => {
            await paused;
            const matches = focus === 'removed' ? [items[19]] : [...items.slice(1, 19), items[19], items[0]];
            await route.fulfill({ json: { items: matches } });
          }, { times: 1 });
          await button('All notes').click();
          await drafts.waitFor();
          if (focus === 'field') await field.focus();
          if (focus === 'row' || focus === 'removed') await drafts.focus();
          resume();
          await results.waitFor();
          const expected = focus === 'row' ? drafts : focus === 'untouched' ? archive : field;
          assert.ok(await expected.evaluate((el) => el === document.activeElement), focus);
          if (focus === 'row') {
            assert.ok(await expected.evaluate((el) => {
              const bounds = el.getBoundingClientRect();
              return bounds.top >= 0 && bounds.bottom <= innerHeight + 1;
            }), 'A focused match must stay visible after reordering');
          }
        }
        landingStep = 'search fails before recent matches arrive';
        for (const includeOrigin of [true, false]) {
          await archive.press('Enter');
          let releaseRecent!: () => void;
          const waiting = new Promise<void>((resolve) => { releaseRecent = resolve; });
          await page.route('**/api/recent-notes', async (route) => {
            await waiting;
            await route.fulfill({ json: { items: includeOrigin ? items : [items[0]], stale: false } });
          }, { times: 1 });
          await page.route(pattern, (route) => route.fulfill({
            status: 200, contentType: 'application/json', body: '{',
          }), { times: 1 });
          await button('All notes').press('Enter');
          await button('Retry').waitFor();
          releaseRecent();
          await drafts.waitFor();
          const expected = includeOrigin ? archive : page.getByRole('heading', { name: 'Recent matches' });
          assert.ok(await expected.evaluate((el) => el === document.activeElement));
        }
        await page.unroute(pattern);
      }
      try {
        if (journey === 'landing')
          await page.clock.install({ time: new Date('2025-02-01T12:00:00Z') });
        await page.goto(url + '/knowledge');
        await page.getByLabel('Knowledge Base token').fill(token);
        await button('Continue').click();
        if (journey === 'landing') {
          await checkLanding();
          await button('Sign out').click();
          await page.getByLabel('Knowledge Base token').waitFor();
          assert.equal(await page.locator('.landing').count(), 0);
          assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
          assert.deepEqual(errors, []);
          continue;
        }
        if (width === 320) {
          for (const phoneWidth of [320, 390]) {
            await page.setViewportSize({ width: phoneWidth, height: 840 });
            await checkSearch('Search notes', 'Search');
          }
          await page.setViewportSize({ width, height: 840 });
        }
        await page.getByLabel('Search notes').fill('Software Factory');
        await button('Search').click();
        await button(/Software Factory.*Factory.md/).click();
        await edit.waitFor();
        const note = page.getByRole('group', { name: 'Note content' });
        assert.equal(await note.count(), 1);
        assert.equal(await note.getByRole('textbox').count(), 0);
        for (const kind of ['Decision', 'Hierarchy', 'Flow']) {
          const control = note.getByRole('button', { name: new RegExp('^' + kind + ' Edit ') });
          const visible = (await control.innerText()).replace(/\s+/g, ' ').trim();
          assert.equal(await note.getByRole('button', { name: visible, exact: true }).count(), 1);
        }
        assert.equal(await page.locator('.drawing').count(), 3);
        assert.equal(await page.locator('article img, article a').count(), 0);
        assert.equal(await page.locator('[role=tab]').count(), 0);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        const description = await edit.evaluate((el) =>
          document.getElementById(el.getAttribute('aria-describedby') ?? '')?.textContent
        );
        assert.match(description ?? '', /Question Did QA pass.*Yes Code review, No Fix and retest/);
        await capture(page, 'note');
        const hierarchy = button(/^Hierarchy Edit Project/);
        const dialog = page.getByRole('dialog', { name: 'Edit diagram' });
        for (const [index, dismissal] of ['Cancel', 'Close', 'Escape'].entries()) {
          await hierarchy.focus();
          await page.keyboard.press('Enter');
          await dialog.waitFor();
          const boxes = dialog.locator('.branch .box');
          assert.deepEqual(await boxes.allTextContents(), presets.Hierarchy.slice(1));
          const branch = dialog.getByLabel('Branch ' + (index + 1), { exact: true });
          if (index !== 1) {
            await dialog.getByLabel('Branch 2', { exact: true }).fill(presets.Hierarchy[index + 1]);
            await branch.fill('Engineering');
          }
          const layout = await boxes.evaluateAll(async (elements) => {
            await document.fonts.ready;
            return elements.map((element) => {
              const range = document.createRange();
              range.selectNodeContents(element);
              const { left, right } = element.getBoundingClientRect();
              return { lines: range.getClientRects().length, left, right, fits: element.scrollWidth <= element.clientWidth };
            });
          });
          for (const [i, box] of layout.entries()) {
            assert.equal(box.lines, 1, `Hierarchy branch ${i + 1} wraps at ${width}px`);
            assert.ok(box.fits && box.left >= 0 && box.right <= width);
            if (i) assert.ok(box.left > layout[i - 1].right, 'Hierarchy boxes need a gap');
          }
          await branch.fill('W'.repeat(60));
          assert.ok(await boxes.nth(index).evaluate((element) => {
            const range = document.createRange();
            range.selectNodeContents(element);
            return range.getClientRects().length > 1 && element.scrollWidth <= element.clientWidth;
          }), 'Long hierarchy labels must wrap without overflow');
          if (dismissal === 'Escape') await page.keyboard.press('Escape');
          else await dialog.getByRole('button', { name: dismissal, exact: true }).press('Enter');
          await dialog.waitFor({ state: 'detached' });
          assert.ok(await hierarchy.evaluate((element) => document.activeElement === element),
            `${dismissal} must restore keyboard focus to the diagram`);
          assert.equal(await button('Undo').count(), 0);
        }
        if (width === 320) await edit.tap();
        else {
          await edit.focus();
          await page.keyboard.press('Enter');
        }
        await page.getByLabel('Yes', { exact: true }).fill('Ignore this');
        await capture(page, 'edit');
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
        await page.route(
          '**/api/notes/*?view=history*',
          (r) => r.fulfill({ status: 403, json: { code: 'forbidden' } }),
          { times: 1 }
        );
        await button('History').click();
        await unlock();
        assert.match((await page.locator('article details pre').textContent()) ?? '', /Manual review/);
        await button('Undo').click();
        await edit.waitFor();
        const source = page.locator('article details pre');
        const originalSource = await source.textContent();
        assert.ok(originalSource && !originalSource.includes('Manual review'));
        await history();
        await button('Restore this version').click();
        await checkReview();
        await page.getByRole('heading', { name: /Restore version 2/ }).scrollIntoViewIfNeeded();
        await capture(page, 'restore');
        async function inspectEvidenceAndCancel() {
          await page.getByLabel('Find supporting evidence').fill('regression checks');
          await button('Find evidence').click();
          const evidence = button(/sources\/Checks.md/);
          await evidence.waitFor();
          assert.ok(await button('Confirm restore').isDisabled());
          await evidence.click();
          const details = page.locator('#publish details');
          await details.locator('pre').waitFor();
          assert.equal(await evidence.getAttribute('aria-pressed'), 'true');
          assert.match(await details.locator('summary').innerText(), /^Evidence · /);
          assert.ok((await details.locator('pre').innerText()).trim().length > 0);
          assert.ok(await button('Confirm restore').isEnabled());
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          await button('Cancel restore').click();
          await edit.waitFor();
          assert.equal(await page.locator('#publish').count(), 0);
          assert.equal(await source.textContent(), originalSource);
        }
        if (width === 320) await inspectEvidenceAndCancel();
        else {
          await button('Cancel restore').click();
          await edit.waitFor();
          assert.equal(await source.textContent(), originalSource);
        }
        if (width === 320) {
          await page.setViewportSize({ width: 390, height: 840 });
          await history(true);
          await button('Restore this version').focus();
          await page.keyboard.press('Enter');
          await checkReview();
          await inspectEvidenceAndCancel();
          await history();
          await button('Restore this version').click();
          await checkReview();
          await page.setViewportSize({ width, height: 840 });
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
          // Let the server accept a restore, then lose its response and deny two retries.
          const payloads: string[] = [];
          let accepted = '';
          await page.route(
            '**/api/actions/save_notes',
            async (route) => {
              payloads.push(route.request().postData()!);
              if (payloads.length === 2 || payloads.length === 3) {
                return route.fulfill({ status: payloads.length === 2 ? 403 : 401, json: {} });
              }
              const response = await route.fetch();
              assert.ok(response.ok());
              const receipt = await response.json();
              if (payloads.length === 1) {
                accepted = receipt.id;
                return route.fulfill({ response, body: '{' });
              }
              assert.equal(receipt.id, accepted);
              await route.fulfill({ response });
            },
            { times: 4 }
          );
          await confirm.click();
          await page.getByText(/save may have reached/).waitFor();
          const retry = button('Retry identical request');
          await retry.click();
          await page.getByText(/credential cannot perform/).waitFor();
          await retry.click();
          await unlock();
          await retry.click();
          await page.getByText(/Publication status · queued/).waitFor();
          await capture(page, 'queued');
          assert.ok(accepted);
          assert.equal(payloads.length, 4);
          assert.equal(new Set(payloads).size, 1);
          assert.equal(await page.getByText('Verified version 4').count(), 0);
          await page.route(
            '**/api/note-changes/*',
            (r) => r.fulfill({ status: 401, json: { code: 'unauthorized' } }),
            { times: 1 }
          );
          await button('Check publication').click();
          await unlock();
          await page.getByText(/Publication status · queued/).waitFor();
          // Recovery remounts the note. Observe its live region before the verified readback.
          const announcement = page.locator('.kb.reading > p[role="status"]');
          assert.equal(await announcement.count(), 1);
          assert.equal(await announcement.and(page.getByRole('status')).count(), 1);
          assert.equal(await announcement.textContent(), '');
          assert.equal(await page.getByText(/^Verified version /).count(), 0);
          const updates = await announcement.evaluateHandle((region) => {
            const messages: string[] = [];
            const observer = new MutationObserver(() => {
              const text = region.textContent?.trim();
              if (text) messages.push(text);
            });
            observer.observe(region, { childList: true, characterData: true, subtree: true });
            return { region, messages, observer };
          });
          await publish();
          assert.equal(await announcement.textContent(), '');
          const readsBeforePublication = recentReads;
          const publicationRefresh = page.waitForResponse('**/api/recent-notes');
          await button('Check publication').click();
          await page.getByText('Verified version 4').waitFor();
          await (await publicationRefresh).finished();
          assert.equal(recentReads, readsBeforePublication + 1, 'Verified publication refreshes recents once');
          assert.equal(await announcement.and(page.getByRole('status')).count(), 1);
          assert.equal(await announcement.textContent(), 'Verified version 4');
          assert.deepEqual(
            await updates.evaluate(({ region, messages, observer }) => {
              observer.disconnect();
              return { connected: region.isConnected, messages };
            }),
            { connected: true, messages: ['Verified version 4'] }
          );
          await updates.dispose();
          await button('History').click();
          await page.getByText('Version 4 · Current').waitFor();
          // Exercise a second publication without advancing the shared Git fixture again.
          await button(/Version 3/).click();
          await button('Restore this version').click();
          assert.equal(await announcement.textContent(), '');
          await page.getByLabel('Find supporting evidence').fill('regression checks');
          await button('Find evidence').click();
          await button(/sources\/Checks.md/).click();
          const draft = await source.textContent();
          assert.ok(draft);
          const beforeSecond = recentReads;
          await page.route('**/api/actions/save_notes', async (route) => {
            const { requestId, reason, edits } = route.request().postDataJSON();
            const id = edits[0].id;
            const revision = 'a'.repeat(40);
            await page.route('**/api/note-changes/second', (r) => r.fulfill({ json: {
              id: 'second', requestId, status: 'verified', history: [{ revision, ids: [id] }],
            } }), { times: 1 });
            await page.route('**/api/notes/' + id + '?view=markdown', (r) => r.fulfill({ json: {
              id, revision, version: 5, path: 'wiki/Factory.md', title: 'Software Factory',
              markdown: draft + '\n\nAmended 2026-12-29 — ' + reason + ' ([[sources/Checks]])\n',
            } }), { times: 1 });
            await route.fulfill({ json: { id: 'second', requestId, status: 'queued' } });
          }, { times: 1 });
          await button('Confirm restore').click();
          const secondRefresh = page.waitForResponse('**/api/recent-notes');
          await button('Check publication').click();
          await page.getByText('Verified version 5').waitFor();
          await (await secondRefresh).finished();
          assert.equal(recentReads, beforeSecond + 1, 'Each verified restore refreshes recents once');

          // A completed publication refresh cannot stand in for a new browse entry.
          recentItems = items.map((item, index) => index === 0
            ? { ...item, title: 'Changed after publication', path: 'Drafts/Changed.md' }
            : item);
          const readsBeforeReturn = recentReads;
          await button('All notes').click();
          await page.getByRole('heading', { name: 'Recent notes' }).waitFor();
          await button(/Changed after publication.*Drafts\/Changed.md/).waitFor();
          assert.equal(recentReads, readsBeforeReturn + 1, 'All notes must revalidate after publication');
          assert.equal(await button(/Plan.*Drafts\/Plan.md/).count(), 0);
          recentItems = items;
          await page.getByLabel('Search notes', { exact: true }).fill('Software Factory');
          await button('Search').click();
          await button(/Software Factory.*Factory.md/).click();
          await edit.waitFor();

          // Hold a readback across navigation. Even reopening the same note must invalidate the old callback.
          await edit.click();
          await page.getByLabel('Yes', { exact: true }).fill('Superseded');
          await button('Apply to draft').click();
          await page.getByLabel('Find supporting evidence').fill('regression checks');
          await button('Find evidence').click();
          await button(/sources\/Checks.md/).click();
          await button('Save revision').click();
          await page.getByText(/Publication status · queued/).waitFor();
          await publish();
          let release!: () => void;
          const delay = new Promise<void>((resolve) => {
            release = resolve;
          });
          await page.route(
            '**/api/note-changes/*',
            async (route) => {
              await delay;
              await route.continue();
            },
            { times: 1 }
          );
          const started = page.waitForRequest('**/api/note-changes/*');
          await button('Check publication').click();
          await started;
          page.once('dialog', (d) => d.accept());
          await button('All notes').click();
          await page.getByLabel('Search notes').fill('Software Factory');
          await button('Search').click();
          await button(/Software Factory.*Factory.md/).click();
          await edit.click();
          await page.getByLabel('Yes', { exact: true }).fill('New draft');
          await button('Apply to draft').click();
          await button('Undo').waitFor();
          const late = page.waitForResponse(
            (r) => r.url().includes('/api/notes/') && r.url().includes('cursor=')
          );
          release();
          await (await late).finished();
          await page.evaluate(
            () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          );
          assert.match((await page.locator('article details pre').textContent()) ?? '', /New draft/);
          await button('Undo').click();
        }
        await button('Sign out').click();
        assert.equal(await page.locator('article').count(), 0);
        assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
        assert.deepEqual(errors, []);
      } catch (e) {
        if (journey === 'landing') console.error('Landing check:', landingStep, 'metadata reads:', recentReads);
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
