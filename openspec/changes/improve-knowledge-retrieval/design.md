# Design

## Context

Intelli fuses the top 100 candidates from each of two independent branches. Paragraph-sized spans preserve citations, but evidence can span multiple paragraphs and repeated hits can displace other notes. HTTP and MCP already share validation, selection and paging.

## Goals / Non-Goals

Help an assistant find and inspect nearby evidence in one request. Leave grants, storage, source material, direct reads, impact queries, embedding generation, regex limits and default ranking unchanged. Use only synthetic fixtures in the repository.

## Decisions

- Accept one optional literal string on search. The HTTP adapter already forwards string values. Keep context absent from the default response and bind the option to the existing cursor input. Publish client guidance and an example for assistants.
- Retain the original candidate keys and reciprocal rank fusion. Only in nearby mode, rerank the bounded union using a small deterministic bonus for distinct normalized query terms in the title, heading and matched text. Give an exact title preference. Reduce the score of subsequent hits from a note relative to its strongest hit, with a stable final key tie-break. Do this once before paging. Preserve strong evidence from both branches and never manufacture matches from surrounding words.
- Find the matched passage within its authorized document. Project at most two preceding and two following passages with original offsets in ascending order. Treat each as context for the parent note ID and revision. Do not concatenate them into a new citation or follow links to other notes.
- Keep the response bounded by the existing result limit and indexed passage length. Use the existing schema and endpoint boundaries. Do not send document content to a new service.

## Risks / Trade-offs

Near duplicates can still occur across overlapping excerpts. A short context window trades completeness for predictable size. Relevance weights can hurt rare-code retrieval, so compare the same cases with the option omitted and enabled. Report page rank, exact-hit wording, wording including context and abstention separately. Confirm every cited offset. Keep the option opt-in until measured results justify a wider rollout.
