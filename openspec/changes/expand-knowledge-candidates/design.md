# Design

## Context

Search currently takes up to 100 semantic candidates at similarity 0.4 or above and up to 100 exact regex candidates. Nearby mode reranks the same union. A paraphrase with weak semantic similarity and scattered words can miss both lists.

## Goals / Non-Goals

Improve candidate coverage with a controlled retry for difficult questions. Keep the ordinary and nearby-only modes byte-compatible, including cursor inputs. Avoid new infrastructure, query rewriting, global threshold changes and additional model calls.

## Decisions

- Accept the optional literal `recall=expanded` in the shared search schema. Include it in the existing cursor binding without adding a default value. Preserve strict validation for direct reads and impact. Document when an assistant should try expansion.
- Use the same authorized, scope-filtered entries and similarity computation. Retain both original lists. During semantic scoring consider additional passages at or above 0.25 and below 0.4 only when at least two distinct normalized query terms of three or more characters occur across the title, heading and passage. Require at least one in the passage itself. Use the existing Unicode token normalization. Avoid broad matches on common question words.
- Order qualifying candidates deterministically by corroboration and similarity with stable passage keys. Add at most 20 to the semantic tail after the ordinary top 100 selection. Keep the existing fusion, passage deduplication, optional nearby ranking and slicing. Semantic evidence is real even for these additional hits. Preserve the regex branch and its exact match labels independently.
- With no semantic branch, expansion contributes nothing. Preserve degraded responses and the existing unavailable error. Never reinterpret a pattern as query words or use neighboring text as a match.

## Risks / Trade-offs

Additional hits may introduce noise and affect ordering or answer confidence. Bound the work to the same scan and model. Check both candidate coverage and first-page usefulness, compare unanswered questions, and verify all original hits remain reachable. Freeze fresh questions and expected evidence before development. Keep them out of tuning and report them separately from development results. Omit the option to restore existing behavior.
