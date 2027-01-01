import assert from 'node:assert/strict';
import { chromium, type Page } from 'playwright-core';
import { checkTypography } from './visual.ts';
import { randomUUID } from 'node:crypto';
import type { Receipt } from '../server/contracts.ts';
import type { GoalView } from '../server/queries.ts';

export async function exerciseGoals(
  base: string,
  token: string,
  propose: (body: object) => Promise<Receipt>,
  income: () => Promise<GoalView>,
  reportId: string
) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const errors: string[] = [];
  async function open(width: number) {
    const page = await browser.newPage({ viewport: { width, height: 940 } });
    page.setDefaultTimeout(5000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base);
    await page.getByLabel('Reviewer token').fill(token);
    await page.keyboard.press('Enter');
    await page.locator('#requests').waitFor();
    await checkTypography(page);
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
    return page;
  }
  async function fits(page: Page) {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  async function save(page: Page, label: string) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await page.getByText(label === 'Save report' ? 'Report saved for 2025. Verified income is unchanged.' : 'Saved. Workspace refreshed.').waitFor();
  }
  const choose = async (page: Page, label: string) =>
    page.getByLabel('Goal', { exact: true }).selectOption({ label });
  const label = 'Studio pilot';
  try {
    const phone = await open(320);
    await choose(phone, 'Replace employment income');
    assert.match(await phone.locator('#progress').innerText(), /Planning window/);
    assert.match((await phone.locator('#history').textContent()) ?? '', new RegExp(reportId));
    await phone.getByText('Create goal', { exact: true }).click();
    await phone.getByLabel('Goal name').fill(label);
    await fits(phone);
    await save(phone, 'Save goal');
    await choose(phone, label);
    assert.match(await phone.locator('#progress').innerText(), /Unknown/);
    for (const [tier, amount] of [
      ['minimum', '100'],
      ['target', '150'],
      ['aspiration', '200'],
    ]) {
      await phone.getByText('Set milestone', { exact: true }).click();
      await phone.getByLabel('Tier', { exact: true }).selectOption(tier);
      await phone.getByLabel('Milestone (USD)').fill(amount);
      if (tier === 'minimum') await phone.getByLabel('Planning window').fill('Next spring');
      if (tier === 'target') await phone.getByLabel('Deadline').fill('2030-06-01');
      await fits(phone);
      await save(phone, 'Save milestone');
    }
    for (const [value, day] of [
      ['0', '2026-01-05'],
      ['80', '2026-01-06'],
    ]) {
      await phone.getByText('Record progress', { exact: true }).click();
      await phone.getByLabel('Amount (USD)').fill(value);
      await phone.getByLabel('Period (YYYY').fill('2025');
      await phone.getByLabel('Observation date').fill(day);
      await phone.getByLabel('Source', { exact: true }).fill('Owner tally');
      await save(phone, 'Save report');
      assert.equal(await phone.locator('.measurement strong').innerText(), value + ' USD');
    }
    const desktop = await open(1280);
    await choose(desktop, label);
    const panel = await desktop.locator('#progress').innerText();
    for (const text of ['Owner tally', '20 short', '70 short', '120 short', 'Next spring', '2030-06-01'])
      assert.ok(panel.includes(text), text);
    const goal = await income();
    const suggest = () =>
      propose({
        requestId: randomUUID(),
        expectedVersion: goal.version,
        reason: 'Browser review',
        evidenceIds: ['filing'],
        change: {
          action: 'set_milestone',
          tier: 'target',
          value: 189000,
          goalId: goal.id,
          metricId: goal.metricId,
          unit: goal.unit,
        },
      });
    const approved = await suggest();
    const rejected = await suggest();
    for (const page of [desktop, phone]) {
      await page.getByRole('button', { name: 'Reload' }).click();
      await page.getByText('Browser review', { exact: true }).first().waitFor();
      await choose(page, 'Replace employment income');
      await fits(page);
    }
    const requests = (page: Page) => page.locator('.request').filter({ hasText: 'Browser review' });
    const last = requests(desktop).last();
    assert.match(await last.innerText(), /175,000/);
    assert.match(await last.innerText(), /Checked filing excerpt · filings\/filing · 2025-12-20/);
    for (const page of [desktop, phone]) {
      const field = requests(page).last().getByLabel('Review reason');
      await field.fill('Reject this request');
      const verdicts: string[] = [];
      const observe = (r: import('playwright-core').Request) => {
        if (/\/(approve|reject)_change$/.test(r.url())) verdicts.push(r.url());
      };
      page.on('request', observe);
      await field.press('Enter');
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
      page.off('request', observe);
      assert.deepEqual(verdicts, [], 'A reason alone cannot decide a proposal');
    }
    await last.getByLabel('Review reason').fill('Confirmed new target');
    await last.getByText('Approve', { exact: true }).press('Enter');
    await desktop.getByText('189,000 USD', { exact: true }).first().waitFor();
    assert.match((await desktop.locator('#history').textContent()) ?? '', /Previous value · 175,000 USD/);
    assert.equal((await income()).milestones.find((m) => m.label === 'target')?.value, 189000);
    await phone.setViewportSize({ width: 390, height: 844 });
    const stale = requests(phone).first();
    await stale.getByLabel('Review reason').fill('Stale tab');
    await stale.getByText('Approve', { exact: true }).click();
    const conflict = stale.getByRole('alert');
    await conflict.waitFor();
    assert.match(await conflict.innerText(), /This record changed/);
    assert.ok(await conflict.evaluate(el => document.activeElement === el &&
      el.getBoundingClientRect().top >= 0 && el.getBoundingClientRect().bottom <= innerHeight));
    assert.equal(await stale.getByLabel('Review reason').inputValue(), 'Stale tab');
    for (const name of ['Approve', 'Reject'])
      assert.ok(await stale.getByRole('button', { name }).isDisabled());
    const refresh = conflict.getByRole('button', { name: 'Refresh request' });
    await phone.route('**/api/goals?*', route => route.abort(), { times: 1 });
    await refresh.click();
    await conflict.getByText(/Workspace unavailable/).waitFor();
    assert.equal(await stale.getByLabel('Review reason').inputValue(), 'Stale tab');
    assert.ok(await stale.getByRole('button', { name: 'Reject' }).isDisabled());
    await refresh.click();
    // Another pending request can already be stale while this one is still locked.
    await stale.getByText(/Reject this suggestion/).waitFor();
    await stale.getByLabel('Review reason').fill('Superseded');
    await stale.getByText('Reject', { exact: true }).press('Space');
    await phone.getByText('Saved. Workspace refreshed.').waitFor();
    const workspace = async (page: Page) => {
      await page.getByRole('link', { name: 'Workspace', exact: true }).press('Enter');
      await page.locator('#work').waitFor();
      assert.equal(
        await page.getByRole('button', { name: 'Today', exact: true }).getAttribute('aria-pressed'),
        'true'
      );
      await fits(page);
    };
    await phone.setViewportSize({ width: 320, height: 940 });
    await workspace(phone);
    await phone.getByText(/No areas yet/).waitFor();
    const area = (page: Page) => page.getByLabel('Area', { exact: true });
    await area(phone).selectOption({ label: 'Unassigned' });
    await phone.locator('#work').getByText('No matching work due.').waitFor();
    assert.match(await phone.locator('.assignments').innerText(), /Unassigned/);
    await phone.getByLabel('Day (UTC)').fill('2026-01-05');
    await phone.getByRole('button', { name: 'View', exact: true }).click();
    await phone.getByText('Interview a buyer').waitFor();
    assert.equal(await phone.getByText('Create area', { exact: true }).count(), 0);
    await phone.getByRole('button', { name: 'Week', exact: true }).press('Enter');
    await phone.getByText(/2026-01-11/).waitFor();
    assert.equal(await phone.locator('#work .item').count(), 1);
    await phone.getByLabel('Day (UTC)').fill('2026-01-02');
    await phone.getByRole('button', { name: 'View', exact: true }).click();
    await phone.getByText('Prepare questions').waitFor();
    assert.equal(await phone.locator('#work .due b').innerText(), 'Upcoming');
    await phone.getByRole('button', { name: 'Today', exact: true }).press('Enter');
    await phone.getByText('No matching work due.').waitFor();
    await phone.getByRole('button', { name: 'Return to today' }).click();
    await phone.getByLabel('Area name').fill(' Business ');
    await save(phone, 'Create area');
    await phone.getByText('No projects linked to this area.').waitFor();
    await phone.getByLabel('Project', { exact: true }).selectOption('studio');
    await save(phone, 'Link project');
    await phone.locator('.assignments').getByText('Business').waitFor();
    await phone.getByLabel('Area name').fill('Finance');
    await save(phone, 'Create area');
    await phone.getByText('No projects linked to this area.').waitFor();
    const finance = await area(phone).inputValue();
    assert.ok(finance);
    await propose({
      requestId: randomUUID(),
      expectedVersion: 0,
      reason: 'Shared project',
      evidenceIds: ['filing'],
      change: { action: 'link_area', areaId: finance, initiativeId: 'studio' },
    });
    await propose({
      requestId: randomUUID(),
      expectedVersion: 0,
      reason: 'Optional area',
      change: { action: 'create_area', label: 'New category' },
    });
    await workspace(desktop);
    await phone.getByRole('button', { name: 'Reload' }).click();
    const linkRequest = (page: Page) => page.locator('.request').filter({ hasText: 'Shared project' });
    for (const page of [phone, desktop]) {
      const review = linkRequest(page);
      assert.match(await review.locator('.compare').innerText(), /Business[\s\S]*Finance/);
      assert.match(await review.innerText(), /Evidence · filing/);
      await review.getByLabel('Review reason').fill('Both areas apply');
      await fits(page);
    }
    await linkRequest(desktop).getByLabel('Review reason').press('Enter');
    assert.ok(await linkRequest(desktop).getByRole('button', { name: 'Approve' }).isEnabled());
    await linkRequest(desktop).getByRole('button', { name: 'Approve' }).click();
    await desktop
      .locator('.assignments')
      .getByText(/Finance/)
      .waitFor();
    let submissions = 0;
    phone.on('request', (request) => {
      if (request.url().endsWith('/approve_change')) submissions++;
    });
    await linkRequest(phone).getByRole('button', { name: 'Approve' }).click();
    await phone.getByText(/This record changed/).waitFor();
    assert.ok(await linkRequest(phone).getByRole('button', { name: 'Approve' }).isDisabled());
    await phone.getByRole('button', { name: 'Reload' }).click();
    await linkRequest(phone).waitFor({ state: 'detached' });
    assert.equal(submissions, 1);
    const other = phone.locator('.request').filter({ hasText: 'Optional area' });
    await other.getByLabel('Review reason').fill('Already organized');
    await other.getByRole('button', { name: 'Reject' }).click();
    await phone.getByText('No pending suggestions.').waitFor();
    assert.equal(await area(phone).locator('option').count(), 4);
    await area(phone).selectOption({ label: 'Unassigned' });
    await phone.getByText('All projects have an area.').waitFor();
    await area(phone).selectOption({ label: 'Business' });
    const assignments = await phone.locator('.assignments').innerText();
    for (const name of ['Finance', 'Business', 'Test a forecasting studio'])
      assert.ok(assignments.includes(name));
    await fits(phone);
    await phone.getByLabel('Area name').fill('Finance');
    await save(phone, 'Create area');
    await phone.getByText('No projects linked to this area.').waitFor();
    const otherFinance = await area(phone).inputValue();
    assert.notEqual(otherFinance, finance);
    const labels = await area(phone).locator('option').allTextContents();
    for (const id of [finance, otherFinance]) assert.ok(labels.includes('Finance · ' + id));
    await area(phone).selectOption(finance);
    await phone.locator('.assignments').getByText(new RegExp(finance)).waitFor();
    await fits(phone);
    await desktop.getByRole('link', { name: 'Goals', exact: true }).click();
    await desktop.locator('#requests').waitFor();
    assert.equal(await desktop.locator('.request').filter({ hasText: 'Shared project' }).count(), 0);
    await choose(desktop, label);
    await phone.reload();
    await phone.getByLabel('Reviewer token').waitFor();
    assert.equal(await phone.evaluate(() => localStorage.length + sessionStorage.length), 0);
    console.log(
      'Workspace creation, shared project, UTC views, suggestion review and conflict recovery passed'
    );
    await desktop.route('**/api/actions/*', (r) => r.abort());
    await desktop.getByText('Record progress', { exact: true }).click();
    await desktop.getByLabel('Amount (USD)').fill('42');
    await desktop.getByLabel('Source', { exact: true }).fill('Failed save');
    await desktop.getByText('Save report', { exact: true }).click();
    await desktop.getByRole('alert').waitFor();
    assert.match(await desktop.getByRole('alert').innerText(), /unavailable/);
    assert.ok(!(await desktop.getByText('Saved. Workspace refreshed.').count()));
    assert.deepEqual(errors, []);
    console.log('Goals passed at 320 and 1280 pixels, including concurrent review and failed save');
    return { approved, rejected };
  } finally {
    await browser.close();
  }
}
