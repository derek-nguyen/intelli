# Tasks

## 1. Markdown compatibility

- [ ] 1.1 Distinguish absent frontmatter from a declared but invalid block in the shared parser. Reuse path scope and filename title defaults, preserve the body verbatim and infer no other metadata.
- [ ] 1.2 Document supported input, the reserved first-line delimiter, preflight and recovery limits in the Knowledge Base guide.

## 2. Synthetic verification

- [ ] 2.1 Test successful headerless snapshot checks and rejection of malformed or unclosed YAML, NUL, invalid UTF-8 and unsafe entries without leaking content.
- [ ] 2.2 Exercise hybrid retrieval, exact spans, links and scope with headerless text, a BOM, CRLF and body-only metadata lookalikes. Verify one identity before and after adding a header, exact history and byte-preserving export.
- [ ] 2.3 Run type checking, the compatibility suite, Knowledge Base tests and strict OpenSpec validation. Confirm no personal data or source rewrite enters the change.
