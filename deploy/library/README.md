# Managed reader integration

The [public installation](../README.md) serves the reader inside the app. The following applies to the legacy owner proxy only.

The owner-only reader at `/knowledge` on HTTPS 8452 serves the current PostgreSQL revision through a private read-only API. The MCP tools use the same collection. Only the reader receives personal content in the hosted workspace. Offline files and standalone previews omit the link.

## Prepare and verify

1. Use Node 22.20+ in a clean checkout. Run `npm ci`, `npm run build`, `npm run test:browser` and `node tests/library.ts --browser`. Prepare the static sample separately with the [release checks](../README.md). Keep the tested image IDs for explicit owner approval.
2. Follow the [Knowledge Base setup guide](../knowledge/README.md) to verify the encrypted backup, restore and worker before switching readers. The reader requires the app read socket and ignores any leftover snapshots. Keep private routing, no Funnel and the trusted owner binding.
3. Prepare `backend/library` under the installation directory as root with mode 0700. Install the single exact Tailscale login in `owner` and `LIBRARY_HOST=fully.qualified.hostname:8452` in `host.env`. Its root-owned `web` subdirectory needs mode 0755 with a runnable Node binary named `node`, readable `server/library.ts`, the three `dist/goals/library.*` assets and `dist/goals/fonts/`. Keep personal files and credentials outside web roots.
4. Install only the [owner proxy unit](../knowledge/intelli-library.service) under `/etc/systemd/system`. Replace the example `/opt/intelli` prefix in the unit with your actual installation directory. Keep the existing paths on upgrades. Reload systemd, enable the reader and start or restart it during activation. Verify the read-only bind to the API socket directory and the private owner socket. Confirm missing and incorrect identities fail and the owner sees the expected revision.
5. On first install, use `tailscale serve --bg --https=8452 --set-path=/knowledge unix:/run/intelli-library/http.sock`. Keep the root sample on loopback and check other routes are unchanged. From the owner device run `node tests/library-browser.ts https://HOST:8452 --preview` before the approved app update and repeat without `--preview` afterwards. Verify denial on another identity separately.

## Finding a note

Use the top bar to switch sections. Home, Goals and Opportunities use sample data. The paired Knowledge Base uses the current committed revision. Expand a folder to see its children or select it to search all descendants. On a phone, open **Browse collection**.

- **Overview** shows favorites and recently viewed notes. A fresh tab starts with recently updated notes. Choose **All notes** for alphabetical browsing.
- **Search** matches all typed words across the title, path and Markdown. Exact titles and phrases rank first. Use Ctrl+K or Command+K to focus search. Filter by type, topic and the earliest update date, or change the sort order.
- **Preview** opens beside the results on wide screens. Use Close or Escape to return. Follow note links or download the original Markdown from the preview.
- **Favorites** stores up to 200 opaque keys in this browser. A note with a permanent ID keeps its star and recently viewed entry when renamed, moved or edited. The reader resolves keys against the current revision. Clear site storage to remove local preferences.
- **Recently viewed** tracks up to 25 opened notes in this tab. Tab storage also holds the search, selected folders, filters, page, preview ID and scroll positions across section changes. Note contents stay out of browser storage. Storage restrictions can prevent restoring these preferences.

The API supplies each note’s recorded timestamp in UTC. Type defaults to the containing folder when absent. Simple Markdown front matter can supply type, author or source, and topics through `topic`, `topics` or `tags`. No note edits are required.

## Permanent note IDs

The database assigns a permanent UUID to each new note. The reader uses `noteId` for permanent links and a separate stable key for preferences. Downloads require the current revision’s `id` digest. Removing a note invalidates both lookups on the next successful refresh.

### Offline migration of a legacy checkout

This optional utility only assigns IDs in the specified checkout. It never updates the Knowledge Base database. Skip this step for an active Intelli collection.

Use a clean, private checkout with a verified backup and no other writers. From the Intelli checkout after `npm ci`, run the preview first. Replace `CHECKOUT` with the root of the source repository. Omit the policy option only when every approved note can be edited.

```sh
node scripts/backfill-note-ids.ts CHECKOUT --dry-run --policy policy.json
node scripts/backfill-note-ids.ts CHECKOUT --write --policy policy.json
```

The optional policy is a local JSON file such as `{"frozen":["log.md"],"generated":["index.md","catalog.md"]}`. List every immutable source under `frozen`. The tool binds each to a unique unchanged Git blob, allowing moves. Only use `generated` for stable publication paths that always refer to the same output. To make a protected file editable, carry its registered UUID into the front matter and remove its special binding field in the same commit.

The tool reads approved files from HEAD. It validates the whole plan before replacing individual files. It never stages or commits. Review the diff and run the source repository checks. Commit the notes and `intelli-note-keys.json` together. Keep that private registry in Git. It preserves browser keys across the migration and reserves old keys against path reuse. It contains no note bodies. Never serve it as a web asset.

Repeat the preview after commit and expect zero assignments. On interruption, recover from the clean base in an isolated checkout before retrying. To undo a published migration, revert the complete migration commit after checking later edits. Older readers can still read the Markdown. A rollback to path-based keys loses continuity after moves.

## Data and recovery

Search covers titles, paths and literal text, including source Markdown. Folder filters and pages narrow results. Paths disambiguate duplicate names. Link resolution tries exact paths and unique filenames. Links to headings open the containing note. A UUID preview link opens the current approved note, including after a move. Older links based on a path and blob digest expire on changes. Update literal paths in Markdown when moving their targets. Downloads preserve original bytes. Raw HTML remains inert and embedded attachments stay in the vault.

If the reader is unavailable, check the API socket, web role and Knowledge Base database. Follow [database recovery](../knowledge/README.md#operation-and-recovery). The reader returns an error if it cannot verify the current revision.

To revoke browser access, withdraw only the reader with `tailscale serve --https=8452 --set-path=/knowledge off` and stop and disable `intelli-library.service`. MCP delegation is managed separately.
