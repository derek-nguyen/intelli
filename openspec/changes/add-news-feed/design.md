# Design

## Context

The existing Today component renders an offline sample calendar and priorities. The separate API reads dated commitments and reviews. Composio for You routes the six reads through Horizon. The writer has its own action-only endpoint. FreshRSS already refreshes on the private host twice an hour, and its personal account can contain private newsletter URLs.

## Goals / Non-Goals

**Goals**

- Answer “What should I read before today's decisions?” with a short list that explains its relevance. For example, a synthetic headline about Northwind opening a second location might match a watched business and the goal of evaluating expansion opportunities.
- Preserve the source and publication time, show gaps and support deterministic tests against a fixed clock.

**Non-Goals**

- No autonomous research or trading, write tools, private newsletter ingestion, full-text archive, push alerts or general news dashboard. No synchronization of offline browser storage.

## Decisions

### Start with an explicit collection

Define one owner-managed allowlist of public feeds and a small mapping from company names or whole phrases to visible goal IDs or watch labels. Use fixture data first. Prefer a dedicated FreshRSS account or export containing only those feeds if it can be isolated. Verify that isolation using two synthetic collections before connecting anything live. If isolation is unavailable, keep fixtures and defer the connector. Do not reuse the personal account, scrape a browser session or deploy a duplicate feed reader.

Use a bounded background import independent of assistant calls. Read only from a fixed operator-configured source with no redirects, enforce time and size limits, and reject active XML content. Feed text never controls a network request. Retain plain titles and metadata only. Exclude credentials, non-public destinations and unsafe schemes from links. Avoid automatic thumbnails, previews and tracking requests.

### Keep news separate from accepted facts

Use a small per-owner cache with seven days of refresh snapshots. Identify an article by normalized public URL. Strip fragments and known tracking parameters, preserve meaningful query keys and retain publisher provenance. Keep the same identity across headline corrections. Compute relevance on read from visible mappings, using case-insensitive whole phrases. Do not send watch terms to a publisher. Hide removed sources immediately. Never infer that a headline verifies a goal, opportunity or payment.

Use a rolling 24-hour interval ending at the request time. For an earlier day, use its UTC end and the most recent eligible snapshot known by that cutoff, including the watch rules then in effect intersected with current access. Future days and missing history return unavailable news. Deduplicate before applying the ten-story cap, sort ties by stable ID and merge visible reasons. Report coverage per visible source. Failed refreshes keep their last good time. Exclude stale items from the current list.

### Reuse the Today read and layout

Add an optional boolean to the Today query and parse only literal true or false on HTTP. Add an optional news result and a short summary of coverage to the MCP response. Keep the existing task cursor independent. Apply the same scope checks before summaries and structured results. Reuse the reader's existing Composio toolkit, sync its input schema and keep the action catalog unchanged.

Render three items using the existing Today section styles, a typed React component and Storybook states. Bundle synthetic snapshots locally with Today. Article links require a deliberate click and suppress referral data. The offline sample cannot silently become a live private dashboard.

## Risks / Trade-offs

- Explicit terms miss synonyms. Show the matched phrase and test ambiguous names before adding aliases.
- A stale publisher can look like a quiet day. Expose partial failures separately and test each state with a fixed clock.
- A shared collection can reveal private topics. Keep live import disabled until source isolation is demonstrated. Disable import and omit the opt-in field to roll back without touching goals or decisions.
