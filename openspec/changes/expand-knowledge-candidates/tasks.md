# Tasks

## 1. Expanded recall

- [ ] 1.1 Expose and document the optional search-only input across HTTP and MCP with stable validation and cursor binding.
- [ ] 1.2 Supplement the original hybrid results with bounded, term-supported semantic candidates from the same eligible entries, preserving citations, branch health and nearby mode.

## 2. Verification

- [ ] 2.1 Add synthetic tests for weak matches, insufficient support, repeated terms, bounds, deduplication, literal codes, authorization, scope and branch failures.
- [ ] 2.2 Verify transport parity, invalid values, pagination and compatibility. Run strict specification validation, type checking, API and Knowledge Base tests.
- [ ] 2.3 Independently compare the merged baseline and candidate on the private benchmark and previously unseen questions. Report candidate coverage, answer evidence, regressions and no-answer behavior separately. Keep private inputs outside the repository and factory.
