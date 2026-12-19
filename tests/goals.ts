import assert from 'node:assert/strict';
import { chromium, type Page } from 'playwright-core';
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
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
    return page;
  }
  async function fits(page: Page) {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  async function save(page: Page, label: string) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await page.getByText('Saved. Workspace refreshed.').waitFor();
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
    await last.getByLabel('Review reason').fill('Confirmed new target');
    await last.getByText('Approve', { exact: true }).click();
    await desktop.getByText('189,000 USD', { exact: true }).first().waitFor();
    assert.match((await desktop.locator('#history').textContent()) ?? '', /Previous value · 175,000 USD/);
    assert.equal((await income()).milestones.find((m) => m.label === 'target')?.value, 189000);
    const stale = requests(phone).first();
    await stale.getByLabel('Review reason').fill('Stale tab');
    await stale.getByText('Approve', { exact: true }).click();
    await phone.getByText(/This record changed/).waitFor();
    await phone.getByRole('button', { name: 'Reload' }).click();
    await phone
      .getByText(/Reject this suggestion/)
      .first()
      .waitFor();
    await requests(phone).first().getByLabel('Review reason').fill('Superseded');
    await requests(phone).first().getByText('Reject', { exact: true }).click();
    await phone.getByText('Saved. Workspace refreshed.').waitFor();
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
