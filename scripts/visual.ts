// Assemble only the named synthetic checkpoints from this checkout. No traces or raw page data.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { directory, states } from '../tests/visual.ts';

// Published only after the corresponding Playwright assertions and release checks succeed.
const interactions = {
  notes: ['touch-edit', 'keyboard-edit', 'cancel', 'undo', 'history-preview', 'restore-retry', 'verified-readback'],
  overview: ['decision-navigation', 'evidence-toggle', 'keyboard-navigation', 'calendar-states'],
  workspace: ['goal-states', 'area-states', 'keyboard-order'],
  filings: ['catalog', 'ownership-export', 'intake', 'viewport-fit'],
};
const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
assert.equal(sha, process.env.INTELLI_VISUAL);
const dir = directory();
const out = dir + '/report';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage({ offline: true });
  for (const area of Object.keys(states) as (keyof typeof states)[]) {
    const names = states[area];
    const desktop = area === 'filings' ? 1056 : 1280;
    const frames = [];
    const scans = [];
    for (const width of [320, desktop]) {
      for (const state of names) {
        if (state === 'queued' && width !== 320) continue;
        const prefix = dir + '/' + state + '-' + width;
        const scan = JSON.parse(await readFile(prefix + '.json', 'utf8'));
        assert.ok(scan.state === state && scan.width === width && scan.passes > 0);
        scans.push(scan);
        frames.push({ state, width, src: 'data:image/png;base64,' + await readFile(prefix + '.png', 'base64') });
      }
    }
    const image = await page.evaluate(async (frames) => {
      const sheet = document.createElement('canvas');
      sheet.width = 1600;
      sheet.height = 940 + Math.ceil(frames.filter(f => f.width !== 320).length / 2) * 720;
      const ctx = sheet.getContext('2d')!;
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(0, 0, sheet.width, sheet.height);
      ctx.font = 'bold 16px sans-serif';
      ctx.fillStyle = '#111827';
      let phone = 0, large = 0;
      for (const frame of frames) {
        const img = new Image();
        img.src = frame.src;
        await img.decode();
        const small = frame.width === 320;
        const x = small ? phone++ * 320 : (large % 2) * 800;
        const y = small ? 0 : 940 + Math.floor(large++ / 2) * 720;
        const w = small ? 320 : 800;
        ctx.fillText(frame.state + ' · ' + frame.width + 'px', x + 10, y + 23);
        ctx.drawImage(img, x, y + 32, w, img.height * w / img.width);
      }
      return sheet.toDataURL('image/png').split(',')[1];
    }, frames);
    const png = Buffer.from(image, 'base64');
    assert.ok(png.length > 1000 && png.length <= 8_000_000);
    await writeFile(out + '/' + area + '.png', png);
    await writeFile(out + '/' + area + '.json', JSON.stringify({ version: 1, sha, area, scans, passed: interactions[area] }));
    console.log(area, scans.length, 'screens', scans.flatMap(s => s.violations).length, 'rule findings');
  }
} finally {
  await browser.close();
}
