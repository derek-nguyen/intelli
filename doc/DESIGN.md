# Intelli design system

Use the **Neutral** for Intelli screens. On Home, lead with the top priority, its evidence and a single action. Follow with other work, then upcoming events. A person opening a workspace should see what needs attention, what it relates to and how recent the information is. Keep the primary question in one reading column. Use a wider comparison only when two pieces of evidence need to be read together.

[Open the interactive guide](design/system.html) locally. It reads the [shared CSS](../src/design-system.css) directly. Expand the color and spacing sections for token names, change the calendar state, and expand the HTML under each example to reuse the markup.

## Where the design came from

[Plane Web on Mobbin](https://mobbin.com/apps/plane-web-3c2ca143-d68e-4036-9b7b-b8e78c6dc917/8191fc46-a5cb-4b8a-b02b-d8cca336e941/screens) is the visual reference. The [initiatives list](https://mobbin.com/screens/c91a7ea7-d970-409b-861a-77cee3ccc286?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) informed the light gray frame, flat white workspace, shaded list headings, counts and restrained use of color. The [project settings view](https://mobbin.com/screens/efd29443-8e32-4e9f-bac9-4ef362fbd676?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) informed the grouped sidebar and fine dividers. Intelli uses a single sidebar for its three destinations.

The frame (`#f2f2f2`), list headings (`#f9f9f9`) and action blue (`#01639a`) are values sampled from the reference image. Treat them as Intelli’s choices. The stylesheet defines the full palette, including Intelli-specific source and sample indicators. Use local CSS, inline SVG and available system fonts for offline use.

## Choose a composition

| When the user wants to… | Start with | Example |
| --- | --- | --- |
| Scan a day or a queue | A title, one line of context, then grouped rows. Lead with the next decision. | Home keeps the remaining events below the ranked priorities. |
| Compare options | A short context line, a title, one labeled control and a panel for each distinct question. | [Decision review](../src/ui/review/Review.tsx) puts history beside income and reveals supporting evidence on demand. |
| Check a source | A source name and refresh time beside the section title. Leave unaffected sections usable. | An unavailable calendar leaves the task list visible. |

Keep Goals, Finance, Business, Career and Learning in the same visual language. Use plain text for a row’s domain and workspace. Use gray for selection. Reserve color for source condition and the primary action. A priority is read-only until the product supports an action. Avoid checkbox or button styling on informational rows.

## Foundations

- **Color** — Use `--frame` around the white `--canvas`, `--surface` on group headings, and `--line` between rows. Use `--ink` for primary text, `--muted` for context, and `--selected` for the current navigation row. Save `--accent` for the primary enabled action. Use charcoal for the workspace mark, navigation, links and priority numbers. Underline text links. Pair every status dot with text.
- **Type** — Use Inter when available, then the local system sans serif. Body text is 14 px with 1.5 line height. Page titles are 24 px on desktop and 22 px on phones. Home uses 24–30 px and a 22–28 px lead priority. Use 15 px section headings, 13 px details and 12 px source notes. Use tabular figures for times and ranks. Keep labels in sentence case.
- **Spacing** — Choose a `--space-*` step on the 4 px scale. Start with 16 px between row elements and 24 px between groups. Use 6 px corners on controls, 8 px on groups and 10 px on the workspace frame.
- **Icons** — Use a 17 px inline outline icon with a 24-unit viewBox and currentColor for navigation. Hide decorative SVG from assistive technology. Keep visible link text and the shared keyboard focus ring.

## Component research

For each visible component or state, inspect a relevant example on Mobbin. Record the screen link, the observed behavior, the adaptation for Intelli, the tradeoff and a desktop and phone check. Reuse the research for the same component across screens. Check the actual build against these decisions, including empty, failed and long-content states.

| Reference and observed component | Intelli adaptation and tradeoff | Check |
| --- | --- | --- |
| [Bonsai](https://mobbin.com/screens/01341608-fe3b-45c3-8d1e-020fbea71557) uses outline navigation and gray selection. [Tiimo](https://mobbin.com/screens/ba0d1fd1-f9dd-4d60-8ad2-5b475604091a) groups tasks under a date. | Move navigation below the briefing on phones. Keep ranks instead of completion controls. The first item takes more space to show its source. | Open notes and week by keyboard, dismiss and check focus. Check long labels and missing sources at 320 px. |
| [Asana](https://mobbin.com/screens/871d4347-8706-440e-924c-88829821c132) leads with a current value. [Airwallex](https://mobbin.com/screens/64c52224-dd85-4916-a31d-97a03c55a5c1) groups history and decisions. | Put amounts ahead of metadata. Let comparisons stack on phones. The longer page keeps evidence near the decision. | Compare current and proposed values, then inspect history and check button alignment. |
| [Shopee](https://mobbin.com/screens/c45d2e3c-bd89-430b-9501-9843182fbce3) puts date ranges beside each other. | Keep compact Today and Week controls and a native date field. Users lose the full calendar overview. | Tab from Today to Week and the area selector. Check a long date and a failed assignment. |
| [ElevenReader](https://mobbin.com/screens/1539c787-17be-41cc-9c9a-6cb684a48d79) stacks labeled fields. [Evernote](https://mobbin.com/screens/2952cb28-ffd2-4c40-abcf-9342b1d7e7d0) leads with result titles. | Keep access guidance near the field and use paths in place of thumbnails. A long source may wrap. | Inspect sign-in, long paths, empty results and the read-only history preview. |
| [Canva](https://mobbin.com/screens/ec51e281-dd55-4b52-a3f7-af6bc0ba328d) groups tools around content. [Vapi](https://mobbin.com/screens/3b5a674a-174c-4ee5-bb67-4c6543ba449e) labels connected nodes. | Keep editing controls beside diagrams. Shape and labels carry meaning with fewer colors. | Check keyboard editing, undo, retry and both edges of the restore actions. |
| [Notion Mail](https://mobbin.com/screens/6cbf9d6c-b0d2-4d89-9ee5-57bbd6fec0cf) pairs a selected row with its reader. [OpenPhone](https://mobbin.com/screens/e8f062ee-eafa-4655-ac0a-61fca9ffe7e2) puts search above files. | Use a neutral selection and allow wrapped metadata in the filing catalog. Fewer rows fit in exchange for complete names. | Check selection, flagged evidence, intake and export at phone and desktop widths in both color schemes. |

## Build another screen

1. Start with a story in [src/ui](../src/ui/) and run `npm run storybook`. Use synthetic data, a fixed local clock and the production components. Follow [Home](../src/ui/today/Today.tsx) and use [Workspace](../src/ui/Workspace.tsx) for the navigation, sample label and main column. Pass the active page to mark its navigation item with `aria-current="page"`.
2. Put one h1 and its context or control in `.page-bar`. Each agenda section uses `.group` with a `.heading`, a descriptive title, a `.count` for current rows and a `.source`. Clear the count whenever rows are withheld. Use `.section-title` or `.panel-title` when heading levels differ from the defaults.
3. Use `AgendaGroup` for lists and `Panel` for decisions. The rendered HTML uses `ul.schedule > li.session` for timed rows or `ol.priorities > li.item` for ranked rows. Put a time or `.rank` first, then a div containing the title and a small detail. For decisions use `.panel`, a labeled `.field` with a native select, and details/summary for optional evidence.
4. Set `data-state` on each source independently. Show rows for `current`, an explicit no-items message for `empty`, a warning with the last known timestamp for `outdated`, and an unavailable message for `unavailable`. Replace affected rows with a single `li.message`. Never show stale items as current.
5. Reuse the shared stylesheet in Storybook and the [offline builder](../scripts/build.py). Edit the [guide template](../src/guide.html) and [TypeScript](../src/guide.ts) to show reusable states. Register new offline entry points in [the Vite build](../scripts/bundle.ts). Run `npm run build` and `npm run test:browser`.

## Responsive checks

The desktop shell reserves 244 px for navigation. Home has a maximum reading width of 780 px. Decision review uses up to 1120 px and stacks panels at 1050 px. At 1030 px, row metadata moves below titles. At 760 px, use 16 px gutters and section gaps, with workspace links below the content. At 480 px, the date and source labels stack under headings. The guide keeps its section links above the content on phones.

Check keyboard focus, navigation, the four source states and long labels at 320 px and desktop width. Keep the guide out of the hosted sample. SEC Filing Analysis retains its separate standalone and embedded styles.
