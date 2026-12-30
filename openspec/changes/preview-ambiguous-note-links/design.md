# Design

## Context

The [compatibility command](../../../scripts/vault-compatibility.ts) already reads a complete local Git tree, validates notes and capture pairs, resolves links and returns unresolved locations. The [resolver](../../../server/markdown.ts) knows which notes compete for a name. The report preserves only a path and start offset. See [the proposal](proposal.md) for the owner's decision.

## Goals / Non-Goals

**Goals**

- Let an owner compare possible meanings of a single reference while rehearsing a migration.
- Make the explanation reproducible using only the same commit, location and matching rules.

**Non-Goals**

- Editing links, importing notes, selecting a winner, fuzzy search, embedding lookup or generating summaries.
- Changes to qualified Markdown paths, attachment handling, web or assistant access, authentication, grants or storage.

## Decisions

### Request one occurrence explicitly

Keep the two-argument command unchanged. Add one optional form, illustrated with a synthetic note beginning with `[[Pilot]]`.

```sh
node scripts/vault-compatibility.ts "$repo" "$revision" --preview-link "Home.md" 0
```

Copy the exact path and decimal start from `unresolvedOrAmbiguousLinks`. Require a nonnegative safe integer. Compare against the pinned tree's entries in memory. Never open a user-supplied path separately. Validate the entire snapshot before emitting any JSON. Return fixed errors on standard error and fail closed. Batch previews would disclose unrelated notes by default.

Use the same full commit as the report. A location can also exist at another revision, so echo the commit in the result. The command can verify only the occurrence in the supplied snapshot.

### Explain the existing match set

Share the resolver's candidate lookup between normal resolution and preview. Use the parser's wikilink positions and raw offsets, including the original token end for the display label. Exclude empty targets, path separators, explicit `.md` suffixes, block references and locations classified as attachments, including missing attachments. Dotted names that match notes remain eligible. A text search could mistake code or a Markdown label for a wikilink.

An exact root path wins. Otherwise collect the existing basename and alias matches. A filename-only lookup would hide competing aliases. Deduplicate by note path, keeping every applicable reason in the fixed order `path`, `basename`, `alias`. Multiple possible notes mean `ambiguous` even when only one has the requested heading. Zero means `missing-target`. One unresolved note means `missing-heading`. A resolved occurrence is ineligible. Keep this explanation transient. A candidate provides evidence for a decision and creates no backlink, action or new note identity.

### Return a small local result

For example, the command could return the following single JSON object for the invocation above.

```json
{
  "revision": "0123456789abcdef0123456789abcdef01234567",
  "source": { "path": "Home.md", "start": 0, "reference": "[[Pilot]]", "context": "[[Pilot]] starts in June." },
  "status": "ambiguous",
  "total": 2,
  "candidatesTruncated": false,
  "textTruncated": false,
  "candidates": [
    { "path": "a/Pilot.md", "reasons": ["basename"], "anchor": "none", "heading": "Launch", "excerpt": "Confirm the June launch window." },
    { "path": "b/Plan.md", "reasons": ["alias"], "anchor": "none", "heading": "Study", "excerpt": "Recruit six volunteers." }
  ]
}
```

Sort distinct paths by UTF-8 bytes before taking ten. Preserve exact path strings. Show the source body around the token, prioritizing the token and splitting remaining space between either side. With no requested heading, use the first nonempty body passage. For a matched heading, use its first nonempty passage before the next heading. Use the first matching section in document order for repeated headings. A missing heading or empty section yields a null excerpt. Use `none`, `matched` or `missing` for anchor status, and null for an unavailable heading.

Treat text as inert strings. Never render markup or follow references. Clip text fields to 160 Unicode code points before JSON escaping. Escape control characters, including terminal escapes. Signal any shortened text separately from omitted paths. These limits let the owner compare short passages while keeping full identities for disambiguation.

## Risks / Trade-offs

- Sensitive local output → Require explicit opt-in and document shell history, scrollback and redirection risks. Keep previews out of logs, telemetry and CI artifacts.
- Truncation can hide the intended target → Report the complete count. The owner can inspect the pinned tree manually. Ordering conveys no preference.
- Shared lookup changes normal results → Compare the original report byte for byte on synthetic fixtures and protect all other link types with regression tests.

## Migration Plan

Ship only after approval and verification. Existing commands and data need no migration. Revert the optional command and shared lookup changes together to roll back.

For a later usability check, compare manual lookup against previews with five reviewers and 20 blinded synthetic cases, including four with insufficient evidence. Counterbalance the two methods across reviewers and cases. Proposed targets are 30% lower median time, at least 95% correct choices on determinate cases and zero automatic resolutions. Record abstentions separately. These targets have not been measured.
