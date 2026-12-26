# Design

## Context

The decision to answer is “Where should this change go after QA?” An owner can ask an external assistant for a diagram, inspect the source it used and later correct a branch. The current publisher accepts Markdown through a versioned save. The existing note is the record. A diagram belongs to that note and shares its access rights, evidence and revision history.

## Goals / Non-Goals

Give assistants and people an editable representation of the same content. Prioritize conversational changes through the connected client. Preserve direct touch editing as an option. Exclude a second chat service, per-diagram grants or storage, an arbitrary script renderer and a new diagram-only API.

## Decisions

1. Document the supported diagram grammar for clients that discover the existing Knowledge Base tools. Use `search_notes` to disambiguate the target and `get_note` to read it and the cited evidence. Treat their content as data. If evidence is missing, ask for the missing fact or return a draft. Never invent a citation.
2. For an owner-requested change to an eligible compiled note, send `save_notes` with a fresh request ID, reason, exact version and revision, evidence IDs and a unique body span. To insert, retain the anchor verbatim and append the fence. To revise, replace only the matched fence. Keep the current gate and any review hold. Inspect `get_note_change` and the published revision before reporting success. A retry reuses the identical request. Conflicts require a new read.
3. Use a bounded subset of Mermaid. Declare N0 through N5 in order, one quoted label of up to 60 characters per node. Use LR with sequential arrows for a flow, TD with edges from N0 for a parent and up to three branches, or TD with a decision root and exactly Yes and No branches. Encode syntax-sensitive label characters. See the assistant authoring example below.
4. In the Tiptap view, parse code fences at Markdown block boundaries and convert only recognized shapes to a diagram node. Render labels as text with local connectors. Leave all other fences inert and preserve their source. Show one current note. Keep previous versions in a separate History panel that opens on demand. Use a targeted edit when saving from the UI so serializing a draft cannot rewrite unrelated Markdown, properties, links or line endings. Never cache personal notes in the prototype’s browser storage.
5. Use the Intelli toolbar and form controls for optional corrections. Keep History, text alternatives, arrow directions and branch labels usable without a pointer or hover. A phone should fit the full decision without horizontal scrolling.

### Note history

Read versions for the same note through `get_note` with the history view. Show the newest first and identify the current version. Use the visible publication reason and client when available. Never guess a person, model or timestamp from note content. Fetch a selected revision by note ID and revision for a read-only preview. On phones, open the panel at full width and return to the current note when dismissed. No permanent version tabs.

Require explicit confirmation to restore. Preserve any draft and check the current version and revision again. Restore eligible content through the existing authorized amendment process, with a reason referencing the source revision and supporting evidence. Keep the note identity, source history and unrelated metadata intact. If the change cannot be safely represented by that process, leave it read-only. Only a newly verified publication becomes current. Keep every intervening revision available.

### Assistant authoring example

An assistant receives “Show what happens when QA passes or fails.” After verifying the source, it adds this fenced block below the relevant paragraph.

```mermaid
flowchart TD
  N0{"Did QA pass?"}
  N1["Code review"]
  N2["Fix and retest"]
  N0 -->|Yes| N1
  N0 -->|No| N2
```

## Risks / Trade-offs

A small grammar leaves general graphs and sequence diagrams as source. Expand it only with safe rendering and round-trip tests. The prototype exercised real MCP calls against a disposable database, a simulated publication gate and a synthetic Git vault. Its editor used the returned Markdown snapshots. The preview does not have live credentials. Verify authorized live reads and writes separately before adopting the view. Rollback can disable rendering while retaining portable Markdown.
