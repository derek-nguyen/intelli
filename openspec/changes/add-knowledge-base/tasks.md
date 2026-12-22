# Tasks

## 1. Establish a reversible baseline

- [x] 1.1 Build a disposable Git vault with captures, source and topic notes, duplicate filenames, aliases, attachments, sidecars, a Base, historical revisions and a dirty checkout. Document the expected files, answers and citations and verify the fixture has no personal data.
- [x] 1.2 Add versioned PostgreSQL migrations for identities, grants, index generations and request history. Test fresh install, upgrade, repeated migration and restart. Verify existing records and the six default views are unchanged.
- [x] 1.3 Define strict HTTP and MCP contracts and independent read, capture and revision grants. Document the permission matrix and test discovery, expiry, client isolation and denied calls with no grants.

## 2. Read, search and export

- [x] 2.1 Index an approved snapshot and retain capture IDs, source dates and path history. Rebuild twice and verify stable IDs across a confirmed rename, duplicate titles and missing legacy IDs.
- [x] 2.2 Parse Markdown, YAML, aliases, heading links, block references and embeds. Test relative paths and ambiguous links, ignore fenced examples and verify backlinks and saved views never duplicate notes.
- [x] 2.3 Build a local passage embedding index with a pinned model and versioned preprocessing. Verify network-disabled inference, stable passage IDs, incremental updates, deletions and atomic rebuilds after a model change. Check a real paraphrase fixture and calibrate the relevance floor against unrelated text.
- [x] 2.4 Add bounded regex matching. Document and test literal escaping for `C++`, an explicit pilot code pattern, blank input, unsupported syntax, length limits and scan timeouts. Assert malformed requests fail before search.
- [x] 2.5 Run both methods independently for every query. Test semantic-only, regex-only and overlapping hits with deterministic rankings. Assert both execute even after an exact hit, collapse duplicate spans, preserve citations and paginate the fused ranking without skips or repeats.
- [x] 2.6 Implement and document `search_notes` and `get_note`. Compare HTTP and MCP queries, labels, exact revision reads, signed-in scopes, history and cursor invalidation. Replay the fixture questions from a fresh session, including missing support, contradictory sources and stale snapshots.
- [x] 2.7 Simulate loss of each retrieval method and then both. Verify degraded status, safe reasons, unavailable responses and successful empty results. Confirm exact reads survive a search outage and that private queries, patterns and vectors stay out of logs and sample files.
- [x] 2.8 Test that an inaccessible target ranking first in both methods is indistinguishable from an absent one in results, order, counts, summaries, backlinks, cursors, revisions and exports. Verify stored instructions cannot trigger actions.
- [x] 2.9 Document owner-only vault export and bounded single-revision Markdown retrieval. Reopen the fixture export in Obsidian and compare bytes, paths, metadata, links, attachment contents and Base membership with the original.

## 3. Save and correct

- [x] 3.1 Implement `save_notes` and `get_note_change` with owner-scoped request tracking. Test lost responses, changed inputs, cross-action ID reuse, stale bases, revoked receipt access, transport limits and concurrent requests.
- [x] 3.2 Support scoped capture and revision batches. Verify inbox routing, duplicate detection, immutable source excerpts, dated amendments, indexed navigation and native history. Reject mixed unauthorized batches without partial changes.
- [x] 3.3 Combine backlinks with hybrid retrieval for correction impact. Verify the lead-time example finds an unlinked paraphrase and literal mention as well as a dependent checklist, preserving previous citations, disagreement and unrelated notes.
- [x] 3.4 Implement isolated checkout preparation with fixed destinations and trusted validation. Test rejected traversal, symlinks, changes to executable content, unexpected generated diffs, validation failures and preservation of dirty user files.
- [x] 3.5 Add checked publication and explicit holds. Document each receipt state. Verify automatic publication, a held draft, rejection feedback, a competing edit and grant loss before push or merge against an isolated test remote.
- [x] 3.6 Reconcile interrupted publication by request and commit. Simulate a lost merge response, missing checks, failed main CI and failed indexing. Verify a retry never republishes and a checked revert preserves intervening work.

## 4. Prove compatibility and recovery

- [x] 4.1 Exercise capture, hybrid recall with both match labels, correction, history and export across fresh sessions through one isolated Composio connection. Verify the existing report, proposal, reviewer and six-view behaviors still pass with `npm run build` and `npm run test:api`.
- [x] 4.2 Rehearse revocation and rollback. Restore an encrypted fixture backup to isolated storage, rebuild the index and compare identity mappings, revision history, pending receipts and retrieval results. Record the runbook and remaining personal onboarding gates.
- [x] 4.3 Run `python3 -m unittest test_hosted` with synthetic markers and inspect sample assets and logs for disclosure. Run `npx --no-install openspec validate --all --strict --no-interactive` and record any unverified scenarios before release review.

## 5. Replace automatic Markdown bookkeeping

- [x] 5.1 Publish only requested notes. Exercise promotion, replay, absent and existing legacy files, scoped history and removal of publication details on grant loss.
- [x] 5.2 Add the local summary export. Verify linked paths, attribution, escaping, exact vault bytes and rejection of stale, mismatched and existing destinations.
- [x] 5.3 Document the transition, update the roadmap and run the API, Knowledge Base, compatibility and strict spec checks.
