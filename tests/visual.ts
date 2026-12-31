import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import axe from 'axe-core';
import type { Page } from 'playwright-core';

declare global {
  interface Window { axe: typeof axe }
}

export const states = {
  notes: ['note', 'edit', 'history', 'restore', 'queued'],
  overview: ['today', 'review', 'guide'],
  workspace: ['goals', 'areas'],
  filings: ['inbox', 'evidence'],
} as const;
export type State = (typeof states)[keyof typeof states][number];

export function directory() {
  const sha = process.env.INTELLI_VISUAL;
  assert.match(sha ?? '', /^[a-f0-9]{40}$/);
  return 'dist/visual/' + sha;
}

// A computed family name alone does not tell us whether the browser fell back.
export async function checkTypography(page: Page) {
  const result = await page.evaluate(async () => {
    const families = ['Plus Jakarta Sans', 'Fira Code'];
    const faces = await Promise.all(families.map(family => document.fonts.load('500 16px "' + family + '"')));
    await document.fonts.ready;
    return {
      loaded: faces.map(list => list.some(face => face.status === 'loaded')),
      family: getComputedStyle(document.querySelector('main')!).fontFamily,
    };
  });
  assert.deepEqual(result.loaded, [true, true]);
  assert.match(result.family, /^["']?Plus Jakarta Sans/);
}

// Only call from isolated fixtures, after sign-in. Never collect HTML, form values or network logs.
export async function capture(page: Page, state: State) {
  if (['guide', 'today', 'review', 'inbox', 'note', 'goals', 'areas'].includes(state)) await checkTypography(page);
  if (!process.env.INTELLI_VISUAL) return;
  const width = page.viewportSize()!.width;
  const dir = directory();
  await mkdir(dir, { recursive: true });
  const prefix = dir + '/' + state + '-' + width;
  assert.equal(await page.locator('input[type=password]:visible').count(), 0);
  // Chromium can still be fading the tapped button's highlight over a newly opened dialog.
  if (state === 'edit' && width === 320) await page.waitForTimeout(400);
  await page.screenshot({ path: prefix + '.png', animations: 'disabled' });
  // DevTools evaluation keeps the application's CSP and normal page loading intact.
  if (!(await page.evaluate(() => 'axe' in window))) await page.evaluate(axe.source);
  const audit = await page.evaluate(async () => {
    const { violations, incomplete, passes } = await window.axe.run({
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    return {
      passes: passes.length,
      violations: violations.map(({ id, impact, nodes }) => ({ id, impact, count: nodes.length })),
      incomplete: incomplete.map(({ id }) => id),
    };
  });
  await writeFile(prefix + '.json', JSON.stringify({ state, width, ...audit }));
  if (state === 'note') {
    assert.deepEqual(audit.violations.filter(v => ['aria-input-field-name', 'label-content-name-mismatch'].includes(v.id)), []);
  }
}
