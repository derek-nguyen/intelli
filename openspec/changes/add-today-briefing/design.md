# Design

## Context

The existing build emits a standalone Filing Desk and an embedded fragment. The standalone wrapper persists research under `filing-desk:workspace:v2` in browser storage. The first Today experiment needs no access to that key.

## Goals / Non-Goals

**Goals** — Keep both pages usable from disk, expose incomplete inputs and test the morning review without any credentials.

**Non-goals** — No framework migration, background sync, financial records or live calendar access.

## Decisions

- Generate a sibling `today.html` from separate sources in `src/` through `scripts/build.py`. Link directly to `./filing-desk.html`. Adding a mode to the desk would couple Today to its selection and persistence logic.
- Embed synthetic priorities and timed events. Local file loading can restrict separate data requests. Resolve sample times relative to a single local clock reading on open. Keep overdue events and tomorrow's events out of the upcoming list.
- Give each source a label, refresh time and items. Validate each independently. A missing or invalid source shows unavailable. A refresh before local midnight shows the previous timestamp and a warning. Only current sources with zero matching items show an empty state. Render labels as text.
- Use the existing Playwright setup with a controlled clock and fixed timezone. Exercise the states on desktop and phone, including a local day that differs from UTC.

## Risks / Trade-offs

- Sample data can look real. Keep a persistent sample label visible on both screen sizes.
- A local file's storage can vary by browser and path. Leave the desk URL and storage code untouched and test with a previously saved shortlist.
- The demo tests usefulness and navigation only. A future proposal must cover authentication, permissions and refresh failures before connecting live sources.
