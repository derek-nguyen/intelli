# Design

## Context

The parser already stores the frontmatter type on the indexed document. Every note outside inbox and sources currently participates in compiled search. The same candidate list feeds the embedding and regex rankings. Both transports share the knowledge service. Impact queries explicitly request all scopes.

## Goals / Non-Goals

Keep the original evidence discoverable without deleting a generated audit trail. The marker selects search results only. It conveys no trust, access rights or permission to execute a file. No import, tagging workflow, storage migration or ranking model change is included.

## Decisions

- Check the existing parsed note type for exact equality. A filename rule would hide authored indexes and miss generated digests with other names. A new flag would duplicate stored metadata. A record without a parsed type remains eligible. An operator introducing this marker to an old vault must refresh the affected revisions and verify the classification.
- Apply selection once in the shared candidate list before either method can use its ranking budget. Filtering a fused page could drop useful evidence or leave a short page. Leave vectors available for explicit searches.
- Keep the existing all-scope request as the opt-in. This also preserves impact analysis. A separate API switch would need additional combinations and client changes. Keep normal collection boundaries and independent read grants.
- Version compiled search cursors so pagination cannot silently skip a note after the policy changes. Preserve unrelated cursor behavior.

## Risks / Trade-offs

- Unmarked generated material still participates. Review metadata during migration. Never infer intent from a path or rewrite an existing vault.
- Anyone who can edit a note could mark it. Direct reads, explicit searches and history retain the evidence. Classification is not a secrecy mechanism.
- A complete empty default search can still have an all-scope match. Explain how to broaden the query and check branch health in the guide.

## Migration Plan

1. On the synthetic fixture add a marked weekly digest with the repeated delivery claim and a unique code, plus authored index and log notes. Compare fixed requests on the same model and content. The initial local run on `c4d33a2` surfaced the digest for all three default probes (claim, paraphrase and unique code).
2. Require zero digest hits for those three defaults. Retain the authored claim and its source, the paraphrase, both navigation notes, explicit all-scope matches and a complete no-hit control. Repeat with a failed retrieval branch. Run the existing correction, history, conflict, export and grant checks.
3. Explain the explicit scope to dependent clients and have them restart old compiled pages. Revert the selection and cursor version to roll back. No data restore is needed. Personal onboarding and deployment require separate decisions.

## Synthetic comparison

Compared `c4d33a2` with [the factory draft](https://github.com/derek-nguyen/intelli/pull/42) at `ae8b6f2`. Both runs used the same local MiniLM-L6-v2 model at `751bff37182d3f1213fa05d7196b954e230abad9` and the initial Markdown fixture from `tests/vault.ts`. The probe used paths as stable fixture IDs, resolved links and embedded each passage with the pinned encoder. It added three compiled notes.

- `index.md` had the title “Curated index” and the body “Manual navigation.”
- `log.md` had the title “Original log” and the body “Authored log entry.”
- `wiki/Weekly.md` had the title “Generated weekly report”, the exact marker and separate paragraphs “Delivery takes six weeks.” and “AUTOREPORT-92”.

| Query and scope | Before | After |
| --- | --- | --- |
| Delivery takes six weeks. (default and explicit compiled) | Four passages including the report | Three passages. Dispatch still matched both ways and cited Quote. |
| time until delivery (default) | Three passages including the report | Dispatch and the unlinked paraphrase |
| AUTOREPORT-92 (default) | One report | Complete, empty |
| Manual navigation. and Authored log entry. (two default searches) | One authored hit each | Same two hits |
| ZXQ98670-wombat (default) | Complete, empty | Complete, empty |
| time until delivery with pattern `PILOT-[0-9]+` (all) | Five passages including the inbox code and report | Same five passages |
| AUTOREPORT-92 (all) | Report matched both ways | Same report and methods |
| Delivery claim with vectors unavailable, then with the regex scan budget exhausted | Report in both degraded runs | Report absent in both. Dispatch and its citation survived each outage. |

All nine healthy searches and both outage probes preserved the order, match labels and citation targets of the remaining hits. The database-backed suite separately exercised conflicting claims, prior revisions, access denial, HTTP and MCP parity, recovery and export. These checks do not measure the prevalence of unmarked reports in a personal vault or verify a hosted deployment.
