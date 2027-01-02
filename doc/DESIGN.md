# Intelli design system

Use flat, high-contrast workspaces with a dark teal rail, mint selection and an orange primary action. On Home, lead with the top priority, its evidence and a single action. Follow with other work, then upcoming events. A person opening a workspace should see what needs attention, what it relates to and how recent the information is. Keep the primary question in one reading column. Use a wider comparison only when two pieces of evidence need to be read together.

[Open the interactive guide](design/system.html) locally. It combines the [theme](../src/theme.css) with the [shared component styles](../src/design-system.css). Expand the color and spacing sections for token names, change the calendar state, and expand the HTML under each example to reuse the markup.

## Where the design came from

UI UX Pro Max supplied the **Flat Design** style, **Productivity Tool** palette and **Friendly SaaS** type system. The design-system query was `productivity knowledge dashboard` with density 7. The typography search for `productivity dashboard` also suggested **Dashboard Data**. Intelli uses that pairing’s Fira Code for structured data, leaving Plus Jakarta Sans for headings, labels and reading.

The [Plane initiatives list](https://mobbin.com/screens/c91a7ea7-d970-409b-861a-77cee3ccc286) informed the grouped rows and counts. Its [project settings](https://mobbin.com/screens/efd29443-8e32-4e9f-bac9-4ef362fbd676) informed the navigation groups. The darker rail separates navigation from the current document. Thin dividers and solid areas group related material without shadows or gradients.

## Font delivery

The two Latin variable WOFF2 files use the [SIL Open Font License](../src/fonts/OFL.txt). They come from `@fontsource-variable/plus-jakarta-sans` 6.0.2 and `@fontsource-variable/fira-code` 6.0.1, both from the `files/*-latin-wght-normal.woff2` subset. The offline builder embeds the fonts and their notice in each portable page and the filing widget. The private reviewer serves both assets from the same origin. Storybook imports the same theme. Keep the system fallbacks for unsupported glyphs.

## Choose a composition

| When the user wants to… | Start with | Example |
| --- | --- | --- |
| Scan a day or a queue | A title, one line of context, then grouped rows. Lead with the next decision. | Home keeps the remaining events below the ranked priorities. |
| Compare options | A short context line, a title, one labeled control and a panel for each distinct question. | [Decision review](../src/ui/review/Review.tsx) puts history beside income and reveals supporting evidence on demand. |
| Check a source | A source name and refresh time beside the section title. Leave unaffected sections usable. | An unavailable calendar leaves the task list visible. |

Keep Goals, Finance, Business, Career and Learning in the same visual language. Use plain text for a row’s domain and workspace. Use mint for selection. Use color for source condition, key values and the primary action. The decorative mountain illustration sits behind the leading Home task and scales down beside its action. Keep the evidence readable with the illustration hidden. A priority is read-only until the product supports an action. Avoid checkbox or button styling on informational rows.

## Foundations

- **Color** — Use `--background` (#F0FDFA) for the page, `--canvas` for white cards and `--ink` (#134E4A) for headings. Use `--primary` (#0D9488) and `--secondary` (#14B8A6) for emphasis, with a darker `--link` for small text. Reserve `--accent` (#EA580C) with `--on-accent` (black) for one primary action per task. Keep approval choices equally weighted. Pair status colors with words.
- **Typography** — Use Plus Jakarta Sans at 16 px with 1.5 line height for the base. Use 34 px page titles on desktop and 28 px on phones, 17–18 px section headings, 14–15 px supporting text and 12 px captions. Use Fira Code for aligned times, amounts, identifiers and short navigation headings. Keep paragraphs in the sans serif.
- **Spacing** — Use the 4 px scale with 16 px between related items, 24 px between groups and 32 px desktop gutters. Round controls by 8 px, groups by 16 px and the priority panel by 20 px.
- **Interaction** — Use a visible focus ring, a light ring on the dark rail and 44 px primary controls. Limit hover transitions to color changes over 160 ms and honor reduced motion. Use outline SVGs with visible labels and hide decorative art from assistive technology.

## Component research

For each visible component or state, inspect a relevant example on Mobbin. Record the screen link, the observed behavior, the adaptation for Intelli, the tradeoff and a desktop and phone check. Reuse the research for the same component across screens. Check the actual build against these decisions, including empty, failed and long-content states.

| Reference and observed component | Intelli adaptation and tradeoff | Check |
| --- | --- | --- |
| [Bonsai](https://mobbin.com/screens/01341608-fe3b-45c3-8d1e-020fbea71557) uses outline navigation and gray selection. [Tiimo](https://mobbin.com/screens/ba0d1fd1-f9dd-4d60-8ad2-5b475604091a) groups tasks under a date. | Keep the active destination visible above the briefing on phones. A compact row takes space up front and keeps the tab order predictable. Keep ranks instead of completion controls. The first item takes more space to show its source. | Open notes and week by keyboard, dismiss and check focus. Check long labels and missing sources at 320 px. |
| [Asana](https://mobbin.com/screens/871d4347-8706-440e-924c-88829821c132) leads with a current value. [Airwallex](https://mobbin.com/screens/64c52224-dd85-4916-a31d-97a03c55a5c1) groups history and decisions. | Put amounts ahead of metadata. Stack amounts on phones. Keep the income tiers in order and show the previous value beside a changed tier. The longer page keeps evidence near the decision. | Switch dates with a comparison open. Check that Enter in a review reason does nothing and a conflict puts focus beside the reason. |
| [Shopee](https://mobbin.com/screens/c45d2e3c-bd89-430b-9501-9843182fbce3) puts date ranges beside each other. | Keep compact Today and Week controls and a native date field. Users lose the full calendar overview. | Tab from Today to Week and the area selector. Check a long date and a failed assignment. |
| [ElevenReader](https://mobbin.com/screens/1539c787-17be-41cc-9c9a-6cb684a48d79) stacks labeled fields. [Evernote](https://mobbin.com/screens/2952cb28-ffd2-4c40-abcf-9342b1d7e7d0) leads with result titles. | Keep access guidance near the field and use paths in place of thumbnails. A long source may wrap. | Inspect sign-in, long paths, empty results and the read-only history preview. |
| [Canva](https://mobbin.com/screens/ec51e281-dd55-4b52-a3f7-af6bc0ba328d) groups tools around content. [Vapi](https://mobbin.com/screens/3b5a674a-174c-4ee5-bb67-4c6543ba449e) labels connected nodes. | Keep editing controls beside diagrams. Shape and labels carry meaning with fewer colors. | Check keyboard editing, undo, retry and both edges of the restore actions. |
| [Notion Mail](https://mobbin.com/screens/6cbf9d6c-b0d2-4d89-9ee5-57bbd6fec0cf) pairs a selected row with its reader. [OpenPhone](https://mobbin.com/screens/e8f062ee-eafa-4655-ac0a-61fca9ffe7e2) puts search above files. | Put the finding above the review controls and tuck export under More. Keep section controls immediately before their content. Fewer rows fit in exchange for complete names. | Check selection, flagged evidence, intake and export at phone and desktop widths in both color schemes. |

## Build another screen

1. Start with a story in [src/ui](../src/ui/) and run `npm run storybook`. Use synthetic data, a fixed local clock and the production components. Follow [Home](../src/ui/today/Today.tsx) and use [Workspace](../src/ui/Workspace.tsx) for the navigation, sample label and main column. Pass the active page to mark its navigation item with `aria-current="page"`.
2. Put one h1 and its context or control in `.page-bar`. Each agenda section uses `.group` with a `.heading`, a descriptive title, a `.count` for current rows and a `.source`. Clear the count whenever rows are withheld. Use `.section-title` or `.panel-title` when heading levels differ from the defaults.
3. Use `AgendaGroup` for lists and `Panel` for decisions. The rendered HTML uses `ul.schedule > li.session` for timed rows or `ol.priorities > li.item` for ranked rows. Put a time or `.rank` first, then a div containing the title and a small detail. For decisions use `.panel`, a labeled `.field` with a native select, and details/summary for optional evidence.
4. Set `data-state` on each source independently. Show rows for `current`, an explicit no-items message for `empty`, a warning with the last known timestamp for `outdated`, and an unavailable message for `unavailable`. Replace affected rows with a single `li.message`. Never show stale items as current.
5. Reuse the shared stylesheet in Storybook and the [offline builder](../scripts/build.py). Edit the [guide template](../src/guide.html) and [TypeScript](../src/guide.ts) to show reusable states. Register new offline entry points in [the Vite build](../scripts/bundle.ts). Run `npm run build` and `npm run test:browser`.

## Responsive checks

The shared desktop shell reserves 232 px for local navigation below the global section bar. Keep Home, Knowledge Base, Goals and Opportunities in this order. Omit the private reader link outside the paired workspace. The signed-in app uses Workspace, Knowledge Base, Goals and Settings on every page. Keep Sign out in Settings only and leave general page reloads to the browser. Highlight the requested section while opening it. Reserve one line for loading status above date controls. The isolated studio keeps its own navigation. Mark the global destination with `aria-current="page"` and the active local view with `aria-current="location"`.

In the reader, keep the search above the results. At widths above 960 px, show the preview alongside results. On narrower screens, let the preview fill the reading area. Keep the originating row and scroll position when closing. Collapse the collection tree behind Browse collection at phone widths.

Home has a maximum reading width of 780 px. Decision review uses up to 1120 px and stacks panels at 1050 px. At 1030 px, row metadata moves below titles. At 760 px, use 16 px gutters and section gaps. Put navigation above the content in document order. Allow context to wrap below a title. Keep the skip link first in the workspace and visible on focus.

## Decision and time states

- Keep reviewer choices explicit. A reason alone never chooses a verdict. A failed decision keeps the reason in place, focuses a warning with a refresh button and prevents another decision until the records reload.
- Label elapsed appointments only when the task carries a scheduled time. A past time says nothing about completion. Mark the first remaining event as next. The sample clock follows local time.
- In Filing desk, show the shortlist label and saved state. Keep the storage summary visible outside the embedded widget. Expand it to explain where changes stay.

Check keyboard focus, navigation, the four source states and long labels at 320 px and desktop width. Keep the guide out of the hosted sample. SEC Filing Analysis shares the theme through scoped standalone and embedded styles. Check both color schemes.
