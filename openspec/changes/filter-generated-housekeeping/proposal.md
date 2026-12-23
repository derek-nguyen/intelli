# Proposal

## Why

A generated digest that repeats a delivery estimate can displace the source a person needs to check. Today default search ranks that digest alongside authored notes, even when its author has explicitly labeled it as bookkeeping.

## What Changes

- Enhance Knowledge Base retrieval with a `feat` change. Exclude compiled notes marked with the exact YAML value `type: generated-housekeeping` from default and explicit compiled search before either retrieval method ranks passages.
- Keep handwritten indexes, ordinary logs and unmarked reports searchable. Preserve explicit all-scope discovery, impact analysis, direct reads, history, citations and export.
- Compare the same synthetic searches before and after filtering, including a repeated claim and an authored navigation note.
- **BREAKING** for clients relying on marked reports in compiled results. Use `scope: all` to find them or read a known ID directly. Restart pagination after the change. Reverting the filter and cursor version restores the previous selection without modifying stored notes.

## Capabilities

### New Capabilities

- `knowledge-base` gains a compiled-search eligibility requirement. This extends the pending [Knowledge Base spec](../add-knowledge-base/specs/knowledge-base/spec.md) on its existing path, which has yet to enter the main spec inventory.

### Modified Capabilities

- `ontology-api` defines matching HTTP and MCP selection and cursor behavior.

## Impact

The HTTP notes endpoint, MCP search tool, shared retrieval path and associated tests and guide change. Existing grants, stored Markdown, note IDs, index storage and embedding model remain unchanged. No personal migration, automatic tagging, filename heuristics, deployment or changes to the vault writer are included.
