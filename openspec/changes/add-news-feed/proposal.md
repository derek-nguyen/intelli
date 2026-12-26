# Proposal

## Why

Today shows scheduled work and priorities. The owner still has to scan separate sources to answer “What changed that deserves my attention today?” A short briefing should connect headlines to a specific goal or watched company and make the original reporting easy to check.

## What Changes

- Add a `feat` for a read-only news feed. Start with explicitly selected public feeds and a small owner-defined list of companies and topics linked to goals across business, finance, career and learning.
- Answer “What changed in the last day?” through Composio for You. Show up to ten recent matches with publisher, publication time, direct article link and a concrete reason for inclusion. Distinguish no matches from incomplete coverage.
- Preview three items below priorities on Today using bundled synthetic data. Keep the offline experience independent of live accounts.
- Treat stories as unverified leads. Reading a headline cannot change a goal, create evidence or initiate another action.

## Capabilities

### New Capabilities

- `news-feed` covers selected sources, matching, deduplication, freshness and safe presentation.

### Modified Capabilities

- `ontology-api` adds an opt-in news section to the existing Today read. The original six-tool reader catalog stays intact.
- `today-briefing` adds a compact, independently dated news preview to the offline sample.

## Impact

The change affects the assistant reader, Today, Storybook and the offline guide. It introduces a bounded, owner-scoped news cache separate from accepted ontology records. Evaluate a dedicated FreshRSS collection as the source. No automatic access to personal subscriptions, private newsletters or saved SEC shortlists. Existing clients keep their response shape unless they request news.

Exclude subscription management, personalized model ranking, full articles, saved or dismissed items, alerts, investment recommendations and automatic writes. Connecting live personal sources or publishing a new deployment requires a separate decision.
