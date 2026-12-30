# Tasks

## 1. Preserve existing link resolution

- [ ] 1.1 Add a synthetic vault to `tests/vault-compatibility.ts` with duplicate names, competing aliases, exact paths and heading collisions. Capture the current report and verify its exact bytes with `node tests/vault-compatibility.ts`.
- [ ] 1.2 Share the lookup in `server/markdown.ts` and expose distinct matching reasons to the local command. Check permutations of note order, exact root precedence, missing headings and unchanged IDs, revisions, offsets and relative Markdown links with resolver tests.

## 2. Preview a reported occurrence

- [ ] 2.1 Add the optional arguments in `scripts/vault-compatibility.ts` using the validated snapshot. Test offset zero and repeated tokens after front matter, a byte order mark, emoji and CRLF. Verify the right label and body context appear.
- [ ] 2.2 Test invalid inputs, unreported locations, unsupported link kinds, unsafe trees and unreadable notes. Assert nonzero exit, empty stdout, redacted stderr and a reproducible result after restoring the snapshot.
- [ ] 2.3 Return the status, count and candidate evidence. Assert the [specified outcomes](specs/knowledge-base/spec.md) for alias collisions, missing targets, missing or repeated headings, empty sections and empty notes. Verify a matching heading never breaks a tie.
- [ ] 2.4 Sort and limit the result. Test twelve distinct matches, varied path order, duplicate reasons, control characters and long Unicode strings. Assert complete paths, the first ten entries, 160-code-point limits and separate truncation flags.
- [ ] 2.5 Document the pinned command, example output, limits and local disclosure risks in `doc/knowledge-base.md`. Run the documented example against the synthetic vault and compare it with the expected JSON.

## 3. Verify compatibility and privacy

- [ ] 3.1 Run the report and preview against a pinned snapshot before and after unrelated working copy edits. Compare output bytes, Git refs, index, files and stored links. Confirm no network calls, extra files or logging of note content.
- [ ] 3.2 Run `npm run typecheck`, `npm run test:knowledge`, `node tests/vault-compatibility.ts` and `npx --no-install openspec validate --all --strict --no-interactive`. Record the tested revision and any scenario that could not be verified.
