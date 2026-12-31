import {readFileSync} from 'node:fs';
import { capture } from './visual.ts';
import type { Browser, Page } from 'playwright-core';
import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {chromium} from 'playwright-core';

const entry = new URL('../filing-desk.html', import.meta.url).href;
const annualURL = 'https://www.sec.gov/Archives/edgar/data/1482981/000148298126000022/coco-20251231.htm';
const annualAccession = '0001482981-26-000022';
const shippingExcerpt = 'Shipping and handling costs were $17,424, $13,100 and $13,261 for the years ended December 31, 2025, 2024, and 2023, respectively.';
let browser: Browser;

before(async () => {
  browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined});
});
after(async () => { await browser?.close(); });

async function checkLayout(page: Page, stage: string) {
  const clipped = await page.locator('#filing-inbox').evaluate(root => {
    const width = document.documentElement.clientWidth;
    const controls = root.querySelectorAll('button, input, select, textarea, a, summary, h1, h2, section');
    return {
      overflow: document.documentElement.scrollWidth - width,
      elements: [...controls].filter(el => {
        const rect = el.getBoundingClientRect();
        return el.getClientRects().length && rect.width > 1 && (rect.left < -1 || rect.right > width + 1);
      }).map(el => el.id || el.textContent.trim().slice(0, 60) || el.tagName),
    };
  });
  assert.deepEqual(clipped, {overflow: 0, elements: []}, stage);
}

for (const embedded of [false, true]) {
  test('phone filing controls align in ' + (embedded ? 'the widget' : 'the standalone page'), async t => {
    const page = await browser.newPage({offline:true});
    t.after(() => page.close());
    if (embedded) {
      const fragment = readFileSync(new URL('../dist/filing-workbench.html', import.meta.url), 'utf8');
      await page.setContent('<!doctype html><body>' + fragment + '</body>');
    } else await page.goto(entry);
    for (const width of [320, 390, 640]) {
      await page.setViewportSize({width, height:900});
      const edges = (selector: string) => page.locator(selector).evaluate(el => {
        const {left, right, height} = el.getBoundingClientRect();
        return {left, right, height};
      });
      const scan = await edges('#fi-scan');
      assert.ok(scan.height >= 44);
      assert.deepEqual(await edges('#fi-picker'), scan);
      assert.ok((await edges('#fi-more')).height >= 44);
      assert.ok(await page.locator('#fi-save').evaluate(el =>
        el.getBoundingClientRect().top === document.querySelector('#fi-more')!.getBoundingClientRect().top));
      assert.equal(await page.locator('#fi-save').innerText(), 'Shortlist');
      assert.equal(await page.locator('#fi-brief').isVisible(), false);
      if (width === 390) {
        assert.ok(await page.locator('.fd-evidence h3').first().evaluate(el => el.getBoundingClientRect().bottom <= 844));
        await page.locator('#fi-picker').press('Tab');
        for (const selector of ['#fi-save','#fi-more', '[data-section="evidence"]', '[data-section="test"]',
          '[data-section="fit"]', '[data-section="catalog"]', '.ev-group summary']) {
          assert.ok(await page.locator(selector + ':focus').count(), selector);
          await page.keyboard.press('Tab');
        }
      }
      await checkLayout(page, 'filing controls at ' + width);
    }
  });
}

async function exportBrief(page: Page) {
  await page.locator('#fi-more').press('Enter');
  await page.locator('#fi-brief').click();
}

async function selectFinding(page: Page, id: string) {
  const picker = page.locator('#fi-picker');
  if (await picker.isVisible()) await picker.selectOption(id);
  else await page.locator(`#fi-list [data-id="${id}"]`).click();
  assert.equal(await picker.inputValue(), id);
  assert.equal(await page.locator('#fi-list [aria-pressed="true"]').getAttribute('data-id'), id);
}

async function selectSection(page: Page, section: string) {
  await page.locator(`#fi-detail [data-section="${section}"]`).click();
}

async function showView(page: Page, view: string) {
  await page.locator(`nav [data-view="${view}"]`).click();
  assert.equal(await page.locator('nav [aria-pressed="true"]').getAttribute('data-view'), view);
}

async function enterDollars(page: Page, key: string, value: string) {
  const input = page.locator(`[data-owner-field="${key}"]`);
  await input.fill(value);
  await input.press('Tab');
}

async function checkEvidenceAndCatalog(page: Page) {
  const reader = page.locator('#fi-detail');
  await page.locator('#fi-scan').selectOption('beverage');
  await selectFinding(page, 'promos');
  await selectSection(page, 'evidence');
  assert.equal(await reader.locator('.ev-group').count(), 3);
  const annual = reader.locator('.ev-group').filter({has: page.locator('summary', {hasText: 'Vita Coco'})});
  await annual.locator('summary').click();
  assert.match(await annual.innerText(), /22\.048M/);
  assert.ok((await annual.innerText()).includes(annualAccession));
  const vendor = reader.locator('.ev-group').filter({has: page.locator('summary', {hasText: 'Vividly'})});
  await vendor.locator('summary').click();
  assert.equal(await vendor.locator('a').count(), 2);
  await checkLayout(page, 'expanded source groups');
  await selectSection(page, 'catalog');
  assert.deepEqual(await reader.locator('.fd-catalog-kind').allTextContents(), ['Different decision', 'Different decision']);
  await reader.locator('[data-catalog-search]').fill('grocery');
  assert.match(await reader.locator('[data-catalog-results]').innerText(), /grocery/i);
  await reader.locator('[data-catalog-search]').fill('nonexistent-catalog-match');
  assert.match(await reader.locator('[data-catalog-results]').innerText(), /No matches/i);
  await page.locator('#fi-save').click();

  await page.locator('#fi-scan').selectOption('industrial');
  await selectFinding(page, 'price-drift');
  assert.equal(await reader.locator('.ev-group').count(), 5);
  await page.locator('#fi-source-toggle').click();
  assert.equal(await page.locator('#fi-sources a').count(), 4);
  assert.match(await page.locator('#fi-sources').innerText(), /Fastenal/);
  await page.locator('#fi-source-toggle').click();
  await selectSection(page, 'catalog');
  assert.match(await reader.locator('.fd-catalog-kind').innerText(), /same hypothesis/i);
  await reader.locator('#fi-verified').check();
  await reader.locator('[data-catalog-search]').fill('Freight Invoice Auditing');
  await reader.locator('[data-link-index]').first().click();
  assert.match(await reader.locator('.attached-idea').innerText(), /Freight Invoice Auditing/);
  await selectSection(page, 'test');
  assert.match(await reader.innerText(), /\$250/);
}

async function checkOwnershipAndExport(page: Page) {
  const reader = page.locator('#fi-detail');
  await selectSection(page, 'fit');
  await enterDollars(page, 'revenue', '10000000');
  await enterDollars(page, 'costs', '6900000');
  await enterDollars(page, 'tax', '25');
  assert.match(await reader.innerText(), /23\.25%/);
  await reader.locator('[data-owner-field="mode"]').selectOption('buy');
  await enterDollars(page, 'share', '10');
  assert.match(await reader.innerText(), /1,575,000/);
  await checkLayout(page, 'ownership');
  await page.locator('#fi-save').click();
  await page.reload();
  assert.equal(await page.locator('#fi-number').innerText(), 'MSM-01');
  assert.equal(await page.locator('#fi-count').innerText(), '2');
  assert.equal(await reader.locator('#fi-verified').isChecked(), true);
  assert.match(await reader.innerText(), /1,575,000/);
  await selectSection(page, 'catalog');
  assert.match(await reader.locator('.attached-idea').innerText(), /Freight Invoice Auditing/);
  await showView(page, 'saved');
  await page.locator('#fi-compare').click();
  assert.match(await reader.innerText(), /Retail promotion accruals/);
  assert.match(await reader.innerText(), /Purchase-price drift/);
  await checkLayout(page, 'comparison');
  await showView(page, 'review');
  await selectFinding(page, 'price-drift');
  await exportBrief(page);
  const output = reader.locator('textarea[readonly]');
  const brief = await output.inputValue();
  assert.match(brief, /https:\/\/www\.sec\.gov/);
  assert.match(brief, /Personal source check: you marked the filing as checked/);
  assert.match(brief, /Reviewer-linked idea: Freight Invoice Auditing/);
  assert.match(brief, /1,575,000/);
  const downloadReady = page.waitForEvent('download');
  await reader.locator('[data-download]').click();
  const download = await downloadReady;
  assert.equal(download.suggestedFilename(), 'price-drift-research-brief.md');
  const chunks = [];
  for await (const piece of await download.createReadStream()) chunks.push(piece);
  assert.equal(Buffer.concat(chunks).toString('utf8'), brief);
  // When both browser clipboard mechanisms deny access, the brief must still be selectable.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: async () => { throw new Error('Denied'); }}});
    document.execCommand = () => false;
  });
  await reader.locator('[data-copy]').click();
  assert.match(await page.locator('#fi-copy-status').innerText(), /selected/i);
  assert.equal(await output.evaluate(el => el instanceof HTMLTextAreaElement && el.selectionEnd - el.selectionStart), brief.length);
  await checkLayout(page, 'export');
  await reader.locator('[data-return]').click();
  assert.ok(await page.locator('#fi-more:focus').isVisible());
  await selectSection(page, 'catalog');
  await reader.locator('[data-unlink]').click();
  await exportBrief(page);
  assert.doesNotMatch(await page.locator('#fi-output').inputValue(), /Reviewer-linked idea:/);
}

async function checkIntake(page: Page) {
  await showView(page, 'intake');
  const intake = page.locator('#fi-intake');
  const field = (name: string) => intake.locator(`[name="${name}"]`);
  const submit = intake.getByRole('button', {name: 'Find operating passages'});
  const quote = 'During the quarter, our shipping costs rose as we incurred higher freight charges on domestic shipments.';
  await field('ticker').fill('QA');
  await field('period').fill('FY 2025');
  await field('section').fill('Synthetic fixture');
  await field('company').fill('QA & Co');
  await field('url').fill('https://example.com/filing');
  await field('text').fill(quote);
  await submit.click();
  const url = field('url');
  const urlError = intake.locator('#fi-url-error');
  const results = intake.locator('#fi-results');
  const checkURLClear = async () => {
    assert.equal(await url.getAttribute('aria-invalid'), null);
    assert.equal(await url.getAttribute('aria-describedby'), null);
    assert.equal(await urlError.isVisible(), false);
    assert.equal(await urlError.textContent(), '');
  };
  assert.equal(await intake.getByRole('alert').count(), 1);
  assert.equal(await urlError.isVisible(), true);
  assert.match(await urlError.innerText(), /SEC filing URL error:.*HTTPS sec\.gov/);
  assert.equal(await url.getAttribute('aria-invalid'), 'true');
  assert.equal(await url.getAttribute('aria-describedby'), 'fi-url-error');
  assert.ok(await url.evaluate(el => el.closest('label')?.nextElementSibling?.id === 'fi-url-error'));
  assert.ok(await url.evaluate(el => el === document.activeElement));
  assert.equal(await url.inputValue(), 'https://example.com/filing');
  assert.equal(await field('text').inputValue(), quote);
  assert.equal(await results.textContent(), '');
  assert.equal(await results.getAttribute('role'), null);
  assert.equal(await page.locator('#fi-status').textContent(), '');
  await checkLayout(page, 'inline SEC filing URL error');
  const correctedURL = 'https://www.sec.gov/Archives/edgar/data/123456/000012345625000001/fixture.htm';
  await url.fill(correctedURL);
  await checkURLClear();
  await url.press('Enter');
  assert.equal(await results.locator('.intake-candidate blockquote').innerText(), quote);
  assert.equal(await url.inputValue(), correctedURL);
  assert.equal(await intake.getByRole('alert').count(), 0);
  await field('period').fill('invalid');
  assert.equal(await results.textContent(), '');
  await submit.click();
  assert.equal(await results.getAttribute('role'), 'alert');
  assert.match(await results.innerText(), /reporting period/i);
  assert.equal(await intake.getByRole('alert').count(), 1);
  await checkURLClear();
  await field('period').fill('FY 2025');
  await field('text').fill('Too short');
  await submit.click();
  assert.match(await results.innerText(), /characters of public filing text/);
  await checkURLClear();
  await url.fill(annualURL);
  await field('text').fill('The company may face higher freight costs if shipping rates rise in future periods.');
  await submit.click();
  assert.match(await page.locator('#fi-results').innerText(), /0 candidates/);
  await field('text').fill(quote + ' ' + quote);
  await submit.click();
  assert.equal(await intake.locator('[data-keep-clip]').count(), 1);
  await intake.locator('[data-keep-clip]').click();
  await submit.click();
  assert.equal(await intake.locator('[data-keep-clip]').count(), 0);
  await intake.locator('[data-open-clip]').first().click();
  assert.match(await page.locator('#fi-detail h1').innerText(), /QA & Co/);
  await exportBrief(page);
  assert.ok((await page.locator('#fi-output').inputValue()).includes(quote));
  await page.locator('[data-return]').click();
  const manualId = await page.locator('#fi-picker').inputValue();
  await page.locator('#fi-disposition').selectOption('investigate');
  await page.locator('#fi-save').click();
  await page.locator('[data-remove]').click();
  assert.equal(await page.locator('#fi-inbox-count').innerText(), '5');
  await page.locator('[data-undo]').click();
  assert.equal(await page.locator('#fi-picker').inputValue(), manualId);
  assert.equal(await page.locator('#fi-disposition').inputValue(), 'investigate');
  assert.equal(await page.locator('#fi-save').getAttribute('aria-pressed'), 'true');
  await showView(page, 'intake');
  await intake.locator('summary', {hasText: 'Load a filing bundle'}).click();
  const doc = {form: '10-K', ticker: 'COCO', company: 'Vita Coco', period: '2025-12-31', filed: '2026-02-18',
    url: annualURL, accession: annualAccession, text: shippingExcerpt};
  const bad = {...doc, accession: '0001482981-26-000099', url: 'not-a-url'};
  const bundle = {format: 'filing-desk-sources-v1', filings: [bad, doc, doc], errors: []};
  await intake.locator('#fi-bundle').setInputFiles({name: 'bundle.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bundle))});
  await intake.locator('[data-import-index]').waitFor();
  assert.match(await page.locator('#fi-import-list').innerText(), /2 malformed or duplicate/);
  await intake.locator('[data-import-index]').click();
  assert.equal(await intake.locator('.intake-candidate blockquote').innerText(), shippingExcerpt);
  await intake.locator('.intake-candidate [data-open="freight"]').click();
  assert.equal(await page.locator('#fi-number').innerText(), 'COCO-03');
  await showView(page, 'intake');
  await intake.locator('[data-keep-clip]').click();
  await intake.getByRole('button', {name: 'Open saved finding'}).click();
  await exportBrief(page);
  const imported = await page.locator('#fi-output').inputValue();
  assert.ok(imported.includes('~~~text\n' + shippingExcerpt + '\n~~~'));
  assert.ok(imported.includes(annualAccession) && imported.includes(annualURL));
  await checkLayout(page, 'imported source brief');
}

for (const [width, colorScheme] of [[1056, 'light'], [320, 'light'], [768, 'light'], [1056, 'dark']] as const) {
  test(`filing desk on a ${width}px ${colorScheme} viewport`, async () => {
    const context = await browser.newContext({viewport: {width, height: 900}, colorScheme, hasTouch: width === 320, offline: true});
    try {
      const page = await context.newPage();
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      page.setDefaultTimeout(5000);
      await page.goto(entry);
      assert.equal(await page.locator('#fi-count').innerText(), '0', 'Each context starts without prior research data');
      await checkLayout(page, 'inbox');
      const record = colorScheme === 'light' && width !== 768;
      if (record) await capture(page, 'inbox');
      await checkEvidenceAndCatalog(page);
      if (record) await capture(page, 'evidence');
      await checkOwnershipAndExport(page);
      await checkIntake(page);
      const legacy = {privateContent: {kind:'filing-inbox-v1', id:'region', view:'review', section:'evidence', saved:['freight'], sources:false}};
      await page.evaluate(widgetState => window.dispatchEvent(new CustomEvent('openai:set_globals', {detail:{globals:{widgetState}}})), legacy);
      assert.equal(await page.locator('#fi-number').innerText(), 'COCO-02');
      await page.locator('[data-return]').click();
      assert.match(await page.locator('#fi-detail h1').innerText(), /regions/i);
      assert.equal(await page.locator('#fi-count').innerText(), '1');
      assert.deepEqual(errors, []);
    } finally { await context.close(); }
  });
}
