# Tasks

## 1. Nearby search

- [ ] 1.1 Add and document the optional nearby mode on search only. Validate the HTTP and MCP input and output and retain existing cursor behavior for callers that omit it.
- [ ] 1.2 Rerank the authorized hybrid candidates deterministically before pagination and return bounded neighboring passages from the same note revision with exact spans and headings.

## 2. Verification

- [ ] 2.1 Exercise neighboring qualifiers, boundaries, Unicode, CRLF, repeated hits, a competing title, literal codes and both branches. Check exact original spans, scope exclusions and unchanged match labels.
- [ ] 2.2 Test transport parity, invalid inputs, stable pagination, mode changes, unauthorized reads and degraded retrieval. Run type checking, Knowledge Base, API and strict OpenSpec checks with synthetic data.
- [ ] 2.3 Compare existing and nearby results privately on identical queries and a fixed snapshot. Report ranking, evidence coverage, unsupported queries and citation integrity separately. Keep data, queries and individual results outside the repository and factory.
