import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

// Cross the failed process and recovery boundary with a synthetic browser profile.
const [phase, base, state] = process.argv.slice(2);
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.match(state, /^\/tmp\/intelli-studio\.[a-zA-Z0-9]{8}\/profile.json$/);
assert.ok(phase === 'save' || phase === 'restore');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const context = await browser.newContext(phase === 'save' ? {} : { storageState: state });
  const page = await context.newPage();
  await page.goto(base + '/filing-desk.html');
  if (phase === 'save') {
    await page.locator('#fi-save').click();
    await context.storageState({ path: state });
  }
  assert.equal(await page.locator('#fi-count').innerText(), '1');
  console.log('Verified sample shortlist at original origin', phase);
} finally {
  await browser.close();
}
