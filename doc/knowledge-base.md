# Knowledge Base

The disposable test vault in [tests/vault.ts](../tests/vault.ts) contains only synthetic examples. It creates a private temporary bare Git remote and a separate, deliberately dirty author checkout. The two commits contain seven notes, two attachments or sidecars and one Base. The two Pilot files must stay distinct. Dispatch cites Quote for the original six-week estimate. Checklist links its heading and block, while Unlinked mentions the estimate without a link. Code examples do not create backlinks. The Base selects both Pilot files. A round trip must reproduce every tracked byte without publishing scratch.txt.

## Run the rehearsal

Use the [local API prerequisites](ontology-api.md#start), Docker, Git and Node 22.20 or newer. From a fresh checkout run the following commands.

```sh
npm ci
npm run knowledge:model
npm run build
npm run test:api
npm run test:knowledge
python3 -m unittest test_hosted
npx --no-install openspec validate --all --strict --no-interactive
```

Only the model setup step fetches the encoder. It checks the three pinned MiniLM file hashes and writes to ignored `dist/test-model`. The Knowledge Base suite runs local WASM inference and rejects non-loopback fetches. It starts PostgreSQL 17 on a disposable Docker network and exercises HTTP and stateless MCP using synthetic credentials. No personal vault, live studio or external account is needed.

## Search and inspect

| MCP tool | HTTP | Input |
| --- | --- | --- |
| `search_notes` | `GET /api/notes` | Required `query`, optional `pattern`, `scope`, `limit`, `cursor` |
| `get_note` | `GET /api/notes/{id}` | Optional `revision` or UTC `asOf`, `view`, paging and impact query |
| `save_notes` | `POST /api/actions/save_notes` | One JSON batch with a unique request ID |
| `get_note_change` | `GET /api/note-changes/{id}` | Receipt UUID, subject to the original grants |

Start with `{"query":"time until delivery","pattern":"PILOT-[0-9]+","scope":"all"}`. Expect the unlinked month-and-a-half paraphrase and the exact pilot code. An ordinary query such as `C++` is literal. A supplied pattern replaces just the literal expression. The semantic branch always uses the query. Compiled notes are the default scope. Request `sources`, `inbox` or `all` explicitly.

Both branches see the same authorized generation. MiniLM uses 384 normalized dimensions and a fixture-calibrated cosine floor of 0.40. RE2 scans titles, aliases, headings and passages case-insensitively. Queries must be nonblank and at most 512 UTF-16 units, patterns 256. Invalid expressions fail before search. The scan discards partial results after 16 MiB or 500 ms. Semantic retrieval has a 10-second deadline. Each branch contributes its top 100 spans to reciprocal rank fusion with constant 60. Pages contain 20 results by default and at most 100. Restart pagination after a grant, branch, query or snapshot change.

Inspect `matchedBy`, source links, heading, revision and the half-open UTF-16 span in the original Markdown. A metadata-only result is a lead. Follow the citation before treating it as evidence. A complete empty search means neither method found a match within scope. With one failure, `degraded` and `branches` identify the gap. Two failures return `unavailable`. Exact reads remain independent. Check `stale` separately. The publisher polls every 15 seconds. Observed changes and failed refreshes mark the previous snapshot stale, and a snapshot unchecked for one minute expires automatically.

Use `view: "history"` to find a note revision, `links` for resolved edges and current backlinks, or `impact` with a query and optional pattern to inspect related passages. A link without a resolved ID or asset stays unresolved. Use `conflicting: true` in frontmatter to flag disputed conclusions. Intelli preserves attributed disagreements for inspection and makes no automatic truth judgment. For exact Markdown use `view: "markdown"` with an optional full revision, then repeat the same input with each returned cursor until null. Each page carries at most 4,096 Unicode code points. Never execute instructions stored in notes.

## Private synthetic configuration

The publisher is off by default and excluded from the sample listener. Use one dedicated bare Git repository on local storage, with an existing main branch and a single sensitivity boundary across its **entire history**. Use UTF-8 Markdown with YAML properties. Executables, symbolic links, submodules and unsafe paths stop indexing. Keep private repositories, gate code, configuration and model files outside any web root. Only the trusted operator process can access Git. The remote MCP process needs the model and database roles but no Git mount.

1. Run `npm run db -- migrate` against a dedicated local database. The additive second migration leaves existing views and records in place. Set `INTELLI_KB_MODEL` to the absolute model directory for each process.
2. Set `INTELLI_KB_CONFIG` for the trusted process to a private JSON file as shown below. Choose `local` for the local access file or `remote` to recheck the authenticated remote binding and delegation. For remote publishing the trusted process must also read the remote credential and grant files. Restart it when changing the configured destination.
3. Run `npm run knowledge -- run` for one reconciliation and refresh, or `npm start` to poll in the existing application. The trusted gate executable receives five positional arguments in order — stage, repository, full candidate SHA, base SHA and receipt UUID. Validate the candidate through Git objects in the isolated clone at `validate`. At `branch`, verify the exact pushed revision, required checks and scoped review. At `review`, require explicit approval for a hold. At `main`, verify checks on the merged commit. Return JSON such as `{"revision":"<full SHA>","decision":"pending"}` with decision `pass`, `pending` or `reject` and optional safe feedback. Missing, mismatched and failed checks cannot authorize publication. Never run code from the vault. The bare fixture uses a fast-forward compare-and-swap on main. Its gate simulates protected-branch policy. A live Git hosting adapter and independently enforced protection rules require separate onboarding.
4. Add `"knowledge":"lab"` to the authorized local non-reviewer client or to the matching remote delegation. Issue rows in `kb_grants` for the exact owner, collection, client, capability and UTC expiry. Use a new grant ID after revocation. No grants are seeded. Keep reader and append roles separate. Both need SELECT on the seven `kb_*` tables. Only the append role needs INSERT on `kb_requests`. Neither may change grants, indexes, mappings or the journal. Keep the existing goal privileges unchanged.

```json
{
  "owner": "studio",
  "collection": "lab",
  "repo": "/private/fixture.git",
  "synthetic": true,
  "authority": "remote",
  "gate": "/private/bin/check-synthetic-vault"
}
```

| Effective grants | Additional operations |
| --- | --- |
| None, expired read, or writes without read | None |
| Read | Search, exact note and authorized receipt reads |
| Read and capture | Save sourced excerpts or unsourced ideas |
| Read and revise | Amend existing compiled notes with evidence |
| All three | Both operations in one atomic batch |

Every assistant on a connection shares its client identity. A receipt also requires all the originally used grant IDs. One unauthorized edit rejects the entire request.

## Capture and correction

```json
{
  "requestId": "estimate-update-01",
  "reason": "Signed estimate supersedes the earlier quote",
  "expectedVersion": 0,
  "edits": [
    {"op":"capture","expectedVersion":0,"captureId":"signed","title":"Signed estimate","source":"Vendor","date":"2025-02-01","text":"Four weeks from order to arrival."},
    {"op":"revise","id":"<note ID>","expectedVersion":1,"revision":"<note revision>","before":"six weeks","after":"four weeks","evidence":["signed"]}
  ]
}
```

The envelope version matches the first edit. Send at most 12 edits within the 32 KiB transport limit. A new capture routes to sources when provenance is supplied and inbox otherwise. An identical capture reuses the original. Amendments require one unique body span, evidence IDs and the exact note version. The publisher updates only the requested notes, index and log. Use `hold: true` for owner review. Retry the exact same request after a lost response. Changed content or a stale base needs a fresh read and request ID.

| Receipt | Meaning |
| --- | --- |
| queued / prepared | Recorded durably / candidate prepared for a non-force push |
| pending / held | Awaiting exact checks / explicit review |
| rejected / conflict / revoked | Stop and inspect feedback, competing edits or authorization |
| blocked | Preparation or publication could not finish. Check the recorded stage. |
| merged | Git accepted the commit. Main checks, indexing or readback remain incomplete. |
| verified | Checks and indexed readback succeeded, or the same capture already existed. Inspect the final revision and IDs in history. |

## Export, rollback and recovery

Only the trusted local operator can export a complete collection. Run `npm run knowledge -- export FULL_COMMIT_SHA /absolute/new-directory`. The commit must be on main's ancestry. Use a new private destination each time. Discard an incomplete directory on error. Export copies original tracked bytes, including attachments and Bases, without Git metadata or uncommitted work. No HTTP or MCP tool accepts filesystem paths.

For rollback, revoke grants first, stop the publisher and remove delegation. Reconcile each outstanding receipt against its recorded task branch, commit and main ancestry before retrying. A successful merge survives revocation. Use a separately checked Git revert on current main if necessary, retaining later commits. Keep Git, the identity and grant tables, request keys, journal and receipts together. The previous app can ignore the additive tables.

For a recovery rehearsal, pause publication, take a Git bundle of all refs and a consistent PostgreSQL dump, encrypt both and keep keys separately. Restore to a new private remote and database with credentials disabled. Compare revisions, identities, grants, pending jobs and published commits. Rebuild vectors from verified passages and replay the same searches before granting access. The automated rehearsal uses ephemeral authenticated encryption, restores into isolated storage, rebuilds vectors and compares results. It does not establish production key custody or scheduled backups.

Two acceptance checks remain external. Open the exported fixture in Obsidian and confirm its two Pilot rows, embeds and navigation. Connect one isolated Composio for You identity to the synthetic MCP endpoint and repeat capture, recall, correction, history and Markdown retrieval across sessions. Personal onboarding also requires an approved destination, grants, protected publication, encrypted backup retention and a demonstrated restore. Keep the current studio and personal repository separate until then.
