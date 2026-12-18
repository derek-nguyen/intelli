# Intelli

**Personal notebook.** An AI can capture a thought in your words, connect it to an open question, and propose an update. A private review page shows its reasoning and evidence so you can accept the change or send feedback. [Run the notebook and review the API](notebook-api.md) · [OpenAPI contract](notebook.openapi.json).

## Filing desk

Filing desk turns operating problems disclosed in SEC filings into source-linked business hypotheses you can compare and test with buyers. Download or clone this repository, then open [filing-desk.html](filing-desk.html) in a browser. The desk works offline. Your shortlist, linked ideas, source checks, excerpts and ownership scenarios stay in that browser. To keep a portable copy of a finding, choose **Export brief → Download .md**.

For the app and optional SEC downloader, [download the repository ZIP](https://github.com/derek-nguyen/intelli/archive/refs/heads/main.zip), extract it, and open the included `filing-desk.html`.

## Try the desk

1. In **Inbox scan**, choose **Industrial supply**. Select **Purchase-price drift → Catalog check** to see its exact match in the business idea catalog. The beverage promotion finding shows two related offers with different jobs. You can also search the 43-record catalog snapshot from December 12, 2026, and link a record to your finding.
2. In **Evidence**, open a publisher to see the filing section, reporting period, source link and limitations. Use **Buyer test** for the buyer, offer or next experiment. Mark **I checked the filing** when you have reviewed the original.
3. In **Ownership fit**, select **Build** or **Buy** and an annual revenue scenario. Enter recognized revenue, all-in pre-tax costs and the effective tax rate. Include market pay for working owners, paid operators and absence coverage. The acquisition case can model losing a commonly controlled customer group with costs held fixed. The earlier team-size and customer-share screen is available under **Earlier search limits (optional)**.
4. Star two findings, open **Shortlist** and choose **Compare shortlist**. Record your decision and export the brief with its source links and assumptions.

## Scan another filing

Choose **Scan a filing** to paste a public SEC passage with its ticker, reporting period and filing URL. Review the candidates and keep the exact excerpts you want. The scanner uses rules for named operating workflows and events. It can miss unfamiliar wording and tables. Open the original filing to check the context and units.

You can paste up to 24,000 characters per scan. The desk keeps up to six compact excerpts, subject to its storage limit. When you need space, export a retained excerpt and use **Remove excerpt**. **Undo** restores the most recent removal in the open session.

## Fetch filings from the SEC

The optional downloader uses Python 3.9 or later and the standard library. Set `SEC_USER_AGENT` to your organization and real contact email if you choose to send automated requests. The downloader can retrieve the latest original 10-K and 10-Q for up to eight tickers. [SEC developer guidance](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data)

```sh
python3 filing_fetch.py COCO ZVIA --cache-dir sec-cache -o filings.json
```

In **Scan a filing → Load a filing bundle**, choose `filings.json`, then **Scan filing**. The original HTML and SEC metadata stay in `sec-cache`. The desk scans extracted text and shows its candidate limits. An incomplete download lists the missing filings in the bundle and exits with status 1. You can still review the available filings.

To repeat a run using an existing SEC cache, without sending a request or supplying a contact:

```sh
python3 filing_fetch.py COCO ZVIA --cache-dir sec-cache --offline -o filings.json
```

## Evaluate the result

For the same issuers and periods, record the minutes spent reading manually and with the desk. Count each retained, source-checked hypothesis once per method. Compare minutes per retained hypothesis and inspect the findings either method missed. A verified disclosure establishes what the company reported. Operator experience and paid tests establish whether the proposed offer solves a buyer's problem.

The published catalog contains a dated snapshot of idea metadata. The source-note links point to the owner's research repository and require access to it. The snapshot and built-in filing examples work offline.

## Development

For feature planning, see the [OpenSpec workflow](AGENTS.md). OpenSpec is a development tool. The offline desk still runs directly in a browser.

The editable interface is in [src](src/). Rebuild the standalone page and run the offline regression checks from the repository root.

```sh
python3 scripts/build.py
python3 -m unittest -v test_filing_fetch
node tests/intake.cjs
node tests/ownership.cjs
```

The browser suite exercises the standalone page at desktop and phone widths, including reload and Markdown download. Install its development dependency and Chromium before running it. You can also set `CHROMIUM_PATH` to an existing Chromium executable.

```sh
npm ci
npx playwright-core install chromium
npm run test:browser
```

## Design history

The [original filing desk](design/prototypes/filing-desk.html) and [inbox prototype](design/prototypes/filing-inbox.html) preserve the two earlier interface sketches. They are HTML fragments for an interactive preview. The standalone app at the repository root contains the current features. [Before-and-after comparison](design/inbox-comparison.png) · [Linear inbox reference on Mobbin](https://mobbin.com/screens/beb9d6b3-ec34-46d7-9332-320fcb32a338)
