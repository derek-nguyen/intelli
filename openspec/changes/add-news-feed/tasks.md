# Tasks

## 1. Prepare selected sources

- [ ] 1.1 Define synthetic public feeds, owner watch terms and visible goal links. Verify two owners cannot see each other's sources, terms, counts or match reasons. Demonstrate isolation with a dedicated FreshRSS test collection before considering live import.
- [ ] 1.2 Implement a bounded importer and seven-day cache of dated snapshots. Test invalid XML, oversize inputs, timeouts, redirects, private addresses, embedded instructions and rejected links. Verify no article requests, source credentials or private watch terms leave the importer.

## 2. Build the briefing

- [ ] 2.1 Normalize links and match visible phrases locally. Test duplicates, tracking parameters, corrected titles, multiple reasons, meaningful query keys and deterministic ordering of the ten newest matches.
- [ ] 2.2 Test publication windows and source refresh times with a fixed clock. Cover empty, partial, outdated, unavailable, earlier and future dates, excluded undated articles and removal of access. Confirm the cache cannot mutate ontology records.

## 3. Offer news through Composio for You

- [ ] 3.1 Add optional includeNews to HTTP Today and MCP get_today with shared filtering and summaries. Verify parity, invalid boolean handling, unchanged default responses, independent pagination and continued task availability during a feed outage.
- [ ] 3.2 Sync the synthetic reader schema in a test environment. Verify the six read tools, authorized briefing, hidden matches and refused writer access through Composio. Confirm disabling import and omitting the flag restores the previous experience.

## 4. Preview on Today

- [ ] 4.1 Add a three-story sample section below priorities using the shared styling. Include keyboard-accessible links, refresh and publication times, match reasons and coverage states in Storybook and the offline guide.
- [ ] 4.2 Run typecheck, API tests, build and browser checks. Verify desktop and phone layouts, keyboard navigation, no network or storage side effects on load, and preserved SEC Filing Analysis access and saved research. Run strict OpenSpec validation.
