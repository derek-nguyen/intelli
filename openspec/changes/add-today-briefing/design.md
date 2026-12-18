# Today · Daily Briefing design

## Context

Today is Intelli’s cross-domain command center. This experiment covers only the Daily Briefing and a link to SEC Filing Analysis under Business → Market Research.

The existing build produces standalone and embedded versions of SEC Filing Analysis. The standalone version saves research under `filing-desk:workspace:v2` in browser storage. Today needs no access to that key.

## Goals / Non-Goals

**Goals** — Keep both pages usable from disk, expose incomplete inputs and test the morning review without any credentials.

**Non-goals** — No framework migration, background sync, financial records or live calendar access.

## Decisions

- Generate a sibling `today.html` from separate sources in `src/` through `scripts/build.py`. Label the link **SEC Filing Analysis** and point it directly to `./filing-desk.html`. A separate page keeps Today independent of the tool’s selection and storage logic.
- Embed synthetic priorities and timed events. Local file loading can restrict separate data requests. Resolve sample times relative to a single local clock reading on open. Keep overdue events and tomorrow's events out of the upcoming list.
- Give each source a label, refresh time and items. Validate each independently. A missing or invalid source shows unavailable. A refresh before local midnight shows the previous timestamp and a warning. Only current sources with zero matching items show an empty state. Render labels as text.
- Use the existing Playwright setup with a controlled clock and fixed timezone. Exercise the states on desktop and phone, including a local day that differs from UTC.

## Risks / Trade-offs

- Sample data can look real. Keep a persistent sample label visible on both screen sizes.
- A local file's storage can vary by browser and path. Preserve the existing SEC Filing Analysis URL and storage code and test with a previously saved shortlist.
- The demo tests usefulness and navigation only. A future proposal must cover authentication, permissions and refresh failures before connecting live sources.
