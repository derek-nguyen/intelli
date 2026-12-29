# Tasks

## 1. List authorized current notes
- [ ] 1.1 Add the strict, bounded recent metadata operation to the private HTTP and MCP read paths. Reuse the existing read grant, final access check and snapshot freshness. Compare the exact returned keys, ordering and statuses on both transports.
- [ ] 1.2 Exercise a synthetic collection with over 20 eligible notes, two identical titles, equal timestamps, a move, a newer deleted item, a superseded version with a later clock time, a marked report and a handwritten index. Verify filter-before-limit behavior, deterministic ties, source and inbox eligibility, repeat reads, unchanged rebuilds and the same top 20 on two fresh clients.
- [ ] 1.3 Test unsupported inputs, missing and stale snapshots, unavailable embeddings, cross-collection denial, non-owner access, mid-request grant replacement and redacted MCP discovery and summaries. Check no-store and hosted sample isolation. Recheck exact reads, citations and rankings on existing HTTP and MCP searches.
- [ ] 1.4 Document the new read in the Knowledge Base guide and run the documented example against synthetic notes.

## 2. Open and resume recent notes
- [ ] 2.1 Add the recent list to the signed-in editor. Cover first visit, loading, empty, stale, unavailable and retry states. Use stable IDs and accessible local dates. Preserve sign-out, draft confirmation, session lock and publication checks.
- [ ] 2.2 On touch and keyboard, open the correct duplicate without typing. Return to the originating query, position and row. Cover a removed note, canceled navigation and refresh after verified publication. Verify no stale content after session changes, no focus on initial entry and no stored reading history.
- [ ] 2.3 Add synthetic recent-list states to Storybook, the offline guide and the private browser fixtures. Verify row alignment, keyboard access and each recovery action.

## 3. Give feedback during search
- [ ] 3.1 Filter recent titles and paths locally and label provisional matches. Replace them with deduplicated hybrid results in first-hit order. Cover an older body-only match, pending with no recent match, true empty results, degraded and stale results, explicit retry and clearing to recents.
- [ ] 3.2 Use a controlled clock to assert zero hybrid requests at 299 ms and exactly one at 300 ms after the last edit. Exercise Enter, Search, an in-flight duplicate, whitespace and composition longer than 300 ms. Verify the timer restarts after composition and no delayed duplicate fires.
- [ ] 3.3 Reverse the order of responses and failures. Clear, open a note, lock and sign out while requests are pending. Verify focus follows a reordered suggestion by ID, falls back safely if removed and never activates another note. Assert that announcements describe settled results.
- [ ] 3.4 Document the two search stages and add provisional, degraded, delayed and empty states to visual fixtures. Check the documented search example in the running editor.

## 4. Verify the complete journey
- [ ] 4.1 Check the Designer’s component table at 320, 390 and 1280 pixels in light and dark themes with long paths, touch, keyboard, zoom and accessibility scans.
- [ ] 4.2 Run typecheck, build, browser, API, Knowledge Base and sample tests, the existing retrieval comparison and strict OpenSpec validation. Record request counts and input-to-visible-list timings separately from full retrieval under delay.
- [ ] 4.3 Obtain independent Designer, QA and Reviewer assessments on the candidate. Record physical phone checks with the software keyboard open and a desktop keyboard pass separately from emulation. Keep release, live permissions and migration outside this change.
