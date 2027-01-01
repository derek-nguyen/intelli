# Intelli

[Changelog](CHANGELOG.md) · [GitHub Releases](https://github.com/derek-nguyen/intelli/releases) · [Release guide](doc/releases.md)

## Self-host Intelli

With Docker and Docker Compose installed, run the following in a new directory.

```sh
git clone https://github.com/derek-nguyen/intelli.git
cd intelli
docker compose up -d
```

Open [localhost:3000](http://localhost:3000) and create your owner account. Choose **Settings → Create token** to connect an MCP client to `http://localhost:3000/mcp`. Enable note edits when the agent should be able to save. The Knowledge Base, Goals, Workspace, native MCP, background worker and PostgreSQL start together. The initial build requires internet access.

See [installation, MCP setup, backups and upgrades](deploy/README.md). Existing managed installations should [plan a migration](deploy/README.md#migrate-an-existing-installation) first.

## Explore Intelli

Try the [offline sample](#offline-sample) or follow the [development instructions](#development).

See the [product roadmap](ROADMAP.md) for current work, pending decisions and planned features.

See [local Goals, Workspace and the MCP server](doc/ontology-api.md) to try the assistant workflow with a synthetic PostgreSQL database.

## Developer workspace demo

Sign in to the local reviewer and choose **Workspace**. It opens on **Today**. Select **Week** to include the rest of the Monday–Sunday week and outstanding work from earlier dates. Both views use UTC. To see the synthetic buyer interview, enter `2026-01-05` and choose **View**. The interview was completed on January 6. Historical views are read-only. **Return to today** restores the current snapshot.

Choose **Unassigned** to find projects without visible memberships. Under **Projects and areas**, create an area, pick an existing project and choose **Link project**. Repeat for a second area to share the same project. Matching area names show their IDs. The area filter changes the work list and project list. A project's other visible memberships stay listed.

**Review suggestions** shows the assistant, reason, evidence references and proposed change. Enter a review reason and choose **Approve** or **Reject**. Enter in the reason field leaves the request pending. If a decision conflicts, choose **Refresh request** beside your reason and check the updated values before deciding. Use **Sign out** or refresh the browser to clear the in-memory token. The offline Home page and hosted sample have no reviewer access.

With Knowledge Base enabled, an assistant can [save and recall project notes](doc/knowledge-base.md#project-notes) through the same MCP connection. Use the project ID so one note can serve work in several areas.

## Offline sample

Open [Home](today.html) in your browser for the offline Daily Briefing. Start with the top priority and open its sample interview notes. Below the other priorities, Upcoming shows the rest of the local day. Choose **View week** to see the supplied events from Monday through Sunday. The sample follows the local clock and refreshes every minute. Passing the interview time leaves its preparation task open. No accounts are connected.

Choose **Decision review** and switch between Jan 5, 7 and 9 to follow a fictional studio from idea to outcome. Expand an option to compare risk, time and missing evidence. It stays open across dates. The January 9 target shows its previous value. See the [data model walkthrough](ontology/README.md) for source references, calculations and offline checks.

Choose **SEC Filing Analysis** to resume your shortlist in the same browser at the original file location.

## SEC Filing Analysis

Filing desk turns operating problems disclosed in SEC filings into source-linked business hypotheses you can compare and test with buyers. Download or clone this repository, then open [filing-desk.html](filing-desk.html) in a browser. The desk works offline. Your shortlist, linked ideas, source checks, excerpts and ownership scenarios stay in that browser. To keep a portable copy of a finding, choose **More → Export brief → Download .md**.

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

Start with the [backend architecture guide](doc/architecture.md) to trace HTTP and MCP requests, follow note commits, indexing and recovery, and find the tests for each change.

The [Knowledge Base](deploy/knowledge/README.md) stores notes in PostgreSQL and offers individual Markdown downloads. See the [web and MCP architecture](doc/architecture.md#knowledge-base-requests). The separate [synthetic studio](doc/knowledge-base.md) uses Git, PostgreSQL and local hybrid search. Run `npm run knowledge:model` once, then `npm run test:knowledge` with Docker available. The suite creates and removes a synthetic vault and database.

Use [Intelli’s design system](doc/DESIGN.md) for new screens. Open the [interactive guide](doc/design/system.html) locally to inspect colors and typography, try the calendar states and reuse the component HTML. The guide, app and Storybook share [one stylesheet](src/design-system.css).

See the [OpenSpec workflow](AGENTS.md#openspec-workflow) and [planned changes](openspec/changes/). Run OpenSpec commands from the repository root.

### Source layout

Each frontend feature keeps its React entry point, components and feature-specific styles or stories together in [src/ui](src/ui/). The shared [workspace frame](src/ui/Workspace.tsx) and [design tokens](src/design-system.css) apply across features.

| Location | What to edit |
| --- | --- |
| [today](src/ui/today/) and [review](src/ui/review/) | Home and Decision Review |
| [filing](src/ui/filing/) | React Filing Desk, including navigation, findings, evidence, import and local storage |
| [goals](src/ui/goals/) | Goals, areas and approval workflows |
| [knowledge](src/ui/knowledge/) | Markdown editor and diagrams for the local studio |
| [library](src/ui/library/) | Read-only Knowledge Base reader with its own access checks in [server/library.ts](server/library.ts) |
| [server](server/) and [ontology](ontology/) | TypeScript services and domain model |
| [scripts](scripts/), [tests](tests/) and [deploy](deploy/) | Build tools, regression checks and deployment files |

Vite builds the React pages for the existing TypeScript services and offline HTML files. The [API image](deploy/api.Dockerfile) builds only the studio pages. The private reader has a [separate deployment](deploy/library/README.md). Rebuild the generated HTML files in the repository root and the guide in [doc/design](doc/design/) after editing their sources.

### Local checks

Use Node.js 22.20+ and Python 3.9+. Rebuild the standalone pages and run the offline regression checks from the repository root.

In a Git checkout, `npm ci` installs a Husky `commit-msg` hook that checks [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/) and [Intelli’s allowed types](AGENTS.md#classifying-changes) with commitlint. Types are case-insensitive. Use `feat(ui): add the daily briefing` for a feature or `fix: preserve the shortlist` for a fix. Mark a breaking change with `!` before the colon or a `BREAKING CHANGE: <description>` footer. Leave a blank line before the body and footer block.

```sh
npm ci
npm run build
node tests/ontology.ts
python3 -m unittest -v test_filing_fetch
node tests/intake.ts
node tests/ownership.ts
```

Write application code, Node scripts, and tests in strict TypeScript. Use `.tsx` for [React components and stories](src/ui/) and `.ts` for other modules. Node runs the scripts and tests directly. Run `npm run typecheck` to check them without rebuilding.

`npm run build` checks types, then Vite compiles each browser entry point to JavaScript. The Python builder embeds each bundle in the generated HTML so the pages open directly from disk. SEC Filing Analysis keeps its standalone and embedded builds. Edit the [guide template](src/guide.html) and [guide behavior](src/guide.ts) to update the offline design guide.

Run `npm run storybook` and open [local Storybook](http://127.0.0.1:6006). **Foundations** shows the design guide, **Components** isolates agenda states and the decision panel, and **Workspaces** shows the complete screens. Under **Daily Briefing**, use Controls to change calendar and priority states independently. In these previews, workspace links log their destination in Actions. Open the standalone pages to navigate between them. All examples use synthetic data. Run `npm run build-storybook` for a static catalog under `dist/storybook/`. Serve that directory over HTTP. It stays outside the hosted sample.

The browser suite builds the catalog and exercises the React stories and standalone pages at desktop and phone widths, including keyboard navigation, reload and Markdown download. Install its development dependency and Chromium before running it. You can also set `CHROMIUM_PATH` to an existing Chromium executable.

```sh
npx playwright-core install chromium
npm run test:browser
```

### Visual verification

Check Intelli runs Playwright on synthetic data, records narrow and desktop screens and audits them with axe. The push run retains annotated contact sheets and rule counts for seven days as `visual-<commit>-<attempt>`. Treat the artifacts as public. Never capture real notes, sign-in forms, credentials or browser traces. The note checks reject unnamed editors and mismatched button labels. Other findings and inconclusive checks need review. Browser emulation cannot establish physical device or screen-reader behavior.

To reproduce on a clean checkout with the test model, Docker and Chromium installed, run `npm run build`, set `INTELLI_VISUAL` to the full commit SHA, then run `npm run test:knowledge`, `npm run test:browser` and `node scripts/visual.ts` in order. Look under `dist/visual/<commit>/report/`. Add checkpoints to the relevant Playwright journey and update the expected states in both the report and factory when a new surface is introduced.

## Design history

The [original filing desk](doc/design/prototypes/filing-desk.html) and [inbox prototype](doc/design/prototypes/filing-inbox.html) preserve the two earlier interface sketches. They are HTML fragments for an interactive preview. The standalone app at the repository root contains the current features. [Before-and-after comparison](doc/design/inbox-comparison.png) · [Linear inbox reference on Mobbin](https://mobbin.com/screens/beb9d6b3-ec34-46d7-9332-320fcb32a338)

## Private sample

Follow [Self-host Intelli](deploy/README.md) for the app, background worker and PostgreSQL. The [managed deployment guide](deploy/studio.md) covers Komodo and the external MCP gateway.

Run `python3 scripts/build.py --hosted --version preview` after installing development dependencies to build only the sample files in `dist/hosted/`. Open `dist/hosted/index.html` for a local preview. The hosted catalog uses fictional records. Local files and HTTPS addresses have separate browser storage. See the [release runbook](deploy/README.md) for Docker checks, private access and rollback.
