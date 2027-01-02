// Exercise the self-hosted pages with read-only synthetic responses. Hold requests
// open so loading states can be asserted without depending on machine speed.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { chromium } from 'playwright-core';

const goal = {
  id: 'lead', label: 'Develop executive skills', unit: 'points', source: 'notes/lead',
  metricId: 'lead-progress', version: 2, recent: [], milestones: [{ label: 'target', value: 10 }],
};
const proposal = {
  goalId: goal.id, expectedVersion: 2, requestId: 'sample', proposalId: 'request',
  recordedAt: '2026-01-04T12:00:00Z', status: 'pending', client: 'studio-assistant',
  reason: 'Include a second exercise.', evidenceIds: ['exercise-log', 'missing'],
  change: { action: 'set_milestone', tier: 'target', value: 20, unit: 'points' },
};
const agents = [
  { id: 'one', name: 'Writer', writable: true, expires_at: '2099-01-01' },
  { id: 'two', name: 'Reader', writable: false, expires_at: '2020-01-01' },
];

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

for (const width of [320, 1280]) {
  test('Hosted navigation and access review at ' + width, async t => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width, height: 850 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(6000);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    const tokens = gate();
    const week = gate();
    const goals = gate();
    const script = gate();
    let attempts = 0;
    let openingGoals = false;
    const origin = 'https://owner.test';
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      const path = url.pathname;
      if (url.origin !== origin || route.request().method() !== 'GET') {
        errors.push('Unexpected request ' + path);
        return route.abort();
      }
      if (path === '/auth/state') return route.fulfill({ json: { state: 'active' } });
      if (path === '/auth/tokens') {
        await tokens.promise;
        attempts++;
        if (attempts === 1) return route.fulfill({ status: 503 });
        return route.fulfill({ json: attempts === 2 ? agents : [] });
      }
      if (path === '/knowledge/list') return route.fulfill({ json: {
        revision: 'demo', collections: [], items: [], total: 0, size: 0, types: [], topics: [],
      } });
      if (path.startsWith('/api/')) {
        if (path === '/api/evidence') {
          if (url.searchParams.get('id') !== 'exercise-log') return route.fulfill({ status: 404 });
          return route.fulfill({ json: { items: [
            { id: 'exercise-log', label: 'Exercise log', source: 'Training', effective: '2026-01-02' },
          ], nextCursor: null } });
        }
        const view = url.searchParams.get('workspace');
        if (view === 'week') await week.promise;
        const items = view === 'projects' ? [{ id: 'example', label: 'Example project', areaIds: [] }] :
          path === '/api/goals' ? [goal] : path === '/api/decisions' ? [proposal] : [];
        return route.fulfill({ json: { items, nextCursor: null } });
      }
      if (path === '/goals') { openingGoals = true; await goals.promise; }
      if (path === '/goals.js' && openingGoals) await script.promise;
      const html = path === '/settings' ? 'account' : path === '/knowledge/' ? 'library' :
        ['/workspace', '/goals'].includes(path) ? 'index' : '';
      if (html) return route.fulfill({
        contentType: 'text/html',
        body: readFileSync('dist/goals/' + html + '.html', 'utf8').replace('<body>', '<body data-hosted="true">'),
      });
      return route.fulfill({ path: 'dist/goals' + path.replace(/^\/knowledge\//, '/') });
    });
    const nav = page.getByRole('navigation', { name: 'Workspaces' });
    async function checkPage(name: string) {
      await nav.locator('a[aria-current="page"]').and(nav.getByText(name, { exact: true })).waitFor();
      assert.deepEqual(await nav.locator('a').allTextContents(), ['Workspace', 'Knowledge Base', 'Goals', 'Settings']);
      assert.equal(await nav.locator('[aria-current]').count(), 1);
      assert.equal(await page.getByRole('button', { name: 'Reload', exact: true }).count(), 0, name);
      assert.equal(await page.getByRole('button', { name: 'Sign out', exact: true }).count(), name === 'Settings' ? 1 : 0, name);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name);
    }
    await page.goto(origin + '/settings');
    await checkPage('Settings');
    await page.getByText('Loading agent tokens…').waitFor();
    assert.equal(await page.getByText('No tokens yet.').count(), 0);
    tokens.resolve();
    await page.getByText(/Current access is unknown/).waitFor();
    assert.equal(await page.getByText('No tokens yet.').count(), 0);
    await page.getByRole('button', { name: 'Retry' }).click();
    await page.locator('.agent').first().waitFor();
    assert.match(await page.locator('.agent').first().innerText(), /Read all notes, attachments.*Create and edit notes and add or remove files without review/);
    assert.match(await page.locator('.agent').last().innerText(), /No access · Expired[\s\S]*Read only. Cannot change notes or files/);
    await page.getByText('How to connect your client').click();
    await page.getByText(/bearer authentication/).waitFor();
    await checkPage('Settings');
    await page.reload();
    await page.getByText('No tokens yet.').waitFor();
    await nav.getByText('Workspace', { exact: true }).click();
    await page.getByText('Unassigned projects').waitFor();
    await checkPage('Workspace');
    const period = page.getByRole('button', { name: 'Week' });
    await page.evaluate(() => document.fonts.ready);
    const before = await period.boundingBox();
    await period.click();
    await page.getByText('Loading workspace…').waitFor();
    assert.deepEqual(await period.boundingBox(), before);
    week.resolve();
    await page.getByText(/Week of/).waitFor();
    assert.deepEqual(await period.boundingBox(), before);
    await period.hover();
    assert.equal(await period.getAttribute('aria-pressed'), 'true');
    assert.equal(await period.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(153, 246, 228)');
    await page.getByRole('link', { name: 'Projects and areas' }).press('Enter');
    await page.locator('#projects:focus').waitFor();
    // Playwright locators wait for navigation. Inspect the departing page
    // on its next frame while the server is still holding the document.
    const feedback = await nav.getByText('Goals').evaluate(async link => {
      (link as HTMLElement).click();
      await new Promise<void>(done => requestAnimationFrame(() => done()));
      return document.querySelector<HTMLElement>('.opening')?.innerText;
    });
    assert.equal(feedback, 'Opening Goals…');
    goals.resolve();
    await page.getByText('Loading Intelli…').waitFor();
    script.resolve();
    await page.locator('#requests .request').waitFor();
    await checkPage('Goals');
    await page.getByText('Record progress', { exact: true }).click();
    await page.getByText(/Points are your own/).waitFor();
    await page.getByText(/weekly tally/).waitFor();
    assert.match(await page.locator('.request').innerText(),
      /Set target milestone[\s\S]*Synthetic studio[\s\S]*Proposed by studio-assistant[\s\S]*Exercise log · Training[\s\S]*Evidence unavailable · missing[\s\S]*Approval sets[\s\S]*Approve/);
    await nav.getByText('Knowledge Base').click();
    await checkPage('Knowledge Base');
    await page.getByRole('button', { name: 'Filters' }).click();
    await page.locator('.project-help a').click();
    await page.locator('#projects:focus').waitFor();
    assert.deepEqual(errors, []);
  });
}
