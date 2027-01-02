# Intelli architecture

One [Docker Compose project](../compose.yaml) serves a single owner and their agents. See [installation and recovery](../deploy/README.md). The browser and MCP use the same committed notes and stable IDs.

```text
      Browser                           Agent
   session cookie                 expiring bearer token
          │                               │
          ▼                               ▼
  Web UI and /api                       /mcp
          └───────────────┬───────────────┘
                          ▼
                   Intelli API (app)
                          │
                          ▼
                   PostgreSQL (db) ◄────► Worker
                          │               verify edits, index notes
                          ▼
             Encrypted backups (operator)
```

## Self-hosting

| Service | Responsibilities | Access |
| --- | --- | --- |
| `app` | Serves owner setup, sign-in, Settings, Workspace, Goals, Knowledge Base and Streamable HTTP MCP. | Separate pools for account and workspace operations, agent reads, the web reader and note submission. The file service uses the account pool in the personal database with access to a dedicated attachment schema. |
| `worker` | Migrates the Knowledge Base, creates the first welcome note, checks queued edits, records receipts and indexes passages. | Exclusive collection lock and the only runtime mount of the operator credential. The app mounts the model cache read-only. |
| `db` | Creates database roles and credentials on first start. Stores accounts, grants, tokens, notes, revisions, requests, receipts and vectors. | PostgreSQL binds to shared container loopback. Only the app HTTP port is published on host loopback. |

Compose builds a single runtime from [public sources](../deploy/api.Dockerfile). The app starts after worker readiness. Recreating the app alone leaves the worker and database running. [PostgreSQL initialization](../deploy/database.sh) writes separate credentials to persistent volumes. The worker prepares [the collection and its access rules](../deploy/knowledge/host.sql). The app migrates the workspace and account schema. Identifiers such as `intelli_personal` and `personal_web` preserve storage compatibility across installations.

The first visitor on localhost claims one owner. [Account management](../server/host-access.ts) stores a salted password hash and digests of session and agent tokens. Browser sessions last seven days. Browser writes require a matching origin. MCP accepts bearer credentials independently of cookies. Settings issues and revokes time-limited read access with optional direct note capture and revision. Agents cannot administer accounts or tokens. Remote HTTPS is optional and requires setup on localhost first.

With [optional OpenID Connect](../deploy/README.md#optional-openid-connect-sign-in), only app receives the confidential client configuration. After owner setup, [the sign-in handler](../server/host-oidc.ts) binds a five-minute authorization attempt to the initiating browser. It exchanges the code with S256 PKCE and checks state, nonce, signature, issuer, audience, expiry and the exact owner subject before issuing the normal browser session. Restarting app discards outstanding attempts. The issuer cannot provision owners or mint MCP credentials. The local sign-in form stays available during provider outages.

## Knowledge Base requests

1. The app authenticates the browser at `/knowledge/#<uuid>`. It forwards reads over an internal Unix socket to [the reader](../server/library-database.ts). Its database role can read two views. The reader refreshes its in-memory listing on revision changes.
2. The app authenticates each [MCP](knowledge-base.md#notes-through-mcp) request at `/mcp`. The tool catalog reflects current grants. Search and retrieval read the same UUIDs and Markdown as the web UI. Links use the installation origin.
3. A save enqueues a request. The [worker](../scripts/personal-knowledge.ts) rechecks grants, versions and exact text, commits the change and records its receipt. Agents poll until verified, then read the UUID. Literal search works while the local index catches up or the pinned model is unavailable.
4. The host checks owner sessions and origins for `/attachments/<note UUID>` separately from the read-only socket. Browser and native MCP operations share [attachment storage](../server/attachments.ts). Each transaction checks the current parent. Agent writes check edit grants and serialize with token revocation. Staging, binary content, metadata and versioned operation receipts stay in the personal database. No binary data goes into the text index. The worker periodically removes unfinished parts older than a day.
5. Operators schedule encrypted backups and [test restores](../deploy/README.md#storage-and-recovery). There is no Git sync, required external MCP gateway or separate reader deployment.

## API entry points

The Compose app uses `server/host.ts` and the shared MCP dispatcher. Standalone studio and managed gateway entry points support development and existing integrations.

| Entry point | Responsibilities and dependencies |
| --- | --- |
| [server/host.ts](../server/host.ts) | Runs the Compose HTTP server and owns the browser and MCP authentication boundaries. |
| [server/main.ts](../server/main.ts) | Starts the loopback HTTP server, checks the database migration, serves reviewer assets and routes `/api` and `/mcp`. Checks host, origin, fetch context and bearer access. Can start the sample site or configured publisher. |
| [server/remote.ts](../server/remote.ts) | Serves origin-free HTTP operations through [private-api.ts](../server/private-api.ts). The transitional command also accepts authenticated MCP. Checks credentials and expiry, loads delegation through `server/remote-access.ts` and verifies PostgreSQL roles. An invalid optional writer leaves reads available. |
| [server/mcp.ts](../server/mcp.ts) | Owns bounded JSON parsing, MCP version checks, SDK transport, tool discovery, dispatch and response validation. Rejects reviewer clients. Local and transitional MCP use `mcpBody`. HTTP actions reuse `json`. |
| [server/knowledge-cli.ts](../server/knowledge-cli.ts) | Runs publication or exports a revision, optionally with summaries. Supplies local or remote authorization and a separate trusted gate. `startPublisher` schedules repeated publication when enabled by the local server. |

`server/contracts.ts` defines shared schemas, principals, permission helpers and problem codes. `server/db.ts` supplies configuration, PostgreSQL pools, transactions and locks. Ordinary views go to `read` in `server/queries.ts`; actions go to `write` in `server/actions.ts`. HTTP and MCP share these operations. Knowledge tools have their own schemas and dispatcher in [server/knowledge.ts](../server/knowledge.ts).

## Studio test workflows

These traces cover the Git-backed studio fixtures. The live Knowledge Base follows the database workflow above.

### Trace a studio search

1. Horizon maps the reviewed `search_notes` tool to private `GET /api/v1/notes?query=orchard`. Locally, `GET /api/notes?query=orchard` reaches `app`, which converts query parameters and selects `search_notes`. Alternatively, send an MCP `tools/call` for `search_notes` with arguments `{"query":"orchard"}` to local `/mcp`. `mcpBody` validates the envelope and returns the original body, including its request ID. The SDK handler dispatches the tool.
2. Both paths call `knowledge`. It derives the owner, client and collection, requires a live read grant and parses `searchInput`. Discovery filters the advertised tools but does not replace authorization at invocation.
3. A read-only, repeatable-read transaction obtains snapshot metadata, current notes through `server/vault.ts` and compatible passage vectors from PostgreSQL. [server/retrieval.ts](../server/retrieval.ts) filters scope and combines local semantic scores from `server/embedding.ts` with regex matches. One failed branch yields degraded results; losing both makes search unavailable.
4. `page` binds pagination to the request and snapshot context. `knowledge` rechecks identity and grants before returning. HTTP sends JSON; MCP validates the output and adds a text summary.

### Trace a studio save

`POST /api/actions/save_notes` and the MCP tool both reach `knowledge`. A writer is mandatory. The private API also requires an explicit hold, a matching snapshot and pinned evidence for revisions. The separate operator checks the candidate and a time-limited independent decision before publication. Inside `enqueue`, an owner lock protects identity and grant checks. Each edit needs its capture or revise grant in addition to read access. An identical retry returns the existing receipt; changing the payload under the same request ID conflicts. New requests require a fresh snapshot and valid edits. PostgreSQL stores the request, grants and base revision in `kb_requests`, not a completed Git write.

[server/publisher.ts](../server/publisher.ts) locks the collection and resumes nonterminal jobs using `kb_journal`. It rechecks authority, grants and the Git base, prepares a candidate in an isolated clone, validates it and pushes a job branch. Branch checks and any requested review precede a conditional update of the synthetic vault's `main` reference.

After merging, the publisher checks the revision, refreshes the PostgreSQL index and compares indexed Markdown with Git before recording `verified`. If interrupted, a later run recognizes an already merged candidate by ancestry and retries verification rather than publishing twice. Inspect the receipt using `get_note_change` or `GET /api/note-changes/{id}`. A `merged` receipt alone does not confirm successful indexing.

## Intended layout and incremental changes

Keep these as responsibilities, not new directories or services:

- **Protocol and access:** HTTP and MCP translate requests, authenticate clients and format responses. Keep ranking and publication decisions elsewhere.
- **Domain workflows:** share queries, actions and Knowledge Base operations across clients. Group related validation and policy with the workflow that enforces them.
- **Data and computation:** keep PostgreSQL access, Git operations, Markdown parsing and local retrieval independent of transport details.

The first extraction moves request parsing from `main.ts` to `mcp.ts`, retaining the former export for callers. Next, isolate one shared workflow at a time when a change warrants it. Keep `server/*.ts` flat: `deploy/api.Dockerfile` copies that pattern and the private evaluator stages only top-level TypeScript. Verify Docker build context, test and CLI imports, and evaluator staging separately before nested moves.

## Studio examples and regression tests

These are hypothetical changes. Obtain OpenSpec approval before changing public behavior.

### Change search ranking

Suppose repeated hits from one note crowd out another in nearby mode. Create two synthetic notes with competing passages in [tests/recall.ts](../tests/recall.ts). Adjust the repeat discount in `nearbyRank`, not the HTTP handler. Expect the second note to move up with `context: "nearby"` while default ordering stays unchanged. Check pagination, scope and degraded search in [tests/knowledge.ts](../tests/knowledge.ts); review the cursor version binding in `knowledge.ts` if ordering changes.

### Add a read-only knowledge tool

For a proposed `count_notes` tool, define strict input and output schemas in `knowledgeTools` and implement the count in `knowledge` against the authorized snapshot. Keep the final grant recheck. `discover` enumerates that registry and `mcp.ts` already dispatches registered knowledge tools. The Horizon catalog is separate. An additional hosted operation requires explicit review of the private route, permissions and schema fixture. Expect a local reader to see and call the tool, but a client without a read grant to receive `forbidden` even on a direct call. Cover both cases in `tests/knowledge.ts`. Use [tests/api.ts](../tests/api.ts) for local HTTP and MCP routing and [tests/remote.ts](../tests/remote.ts) for remote authentication and delegation.

### Change a write policy

Suppose every revision must pass review, even without `hold`. Change the review condition in `publisher.ts`, not tool discovery. Keep the exact-revision gate in `knowledge-cli.ts` and the authorization checks before updating Git. In `tests/knowledge.ts`, submit a revision without `hold`: a pending review should leave it `held` with `main` unchanged. A later pass should allow verification; revocation before merge must prevent publication. Test recovery after an interrupted index refresh too.

## Verification

Run `node --test tests/compose.ts` and `node tests/self-host.ts` for the public install. Repeat with `--model` to require hybrid results. Follow [development prerequisites](../README.md#development), including Docker and the local model. Run `npm run build`, `npm run test:api`, `npm run test:knowledge` and `python3 -m unittest test_hosted`. Check Intelli covers hosted checks through `scripts/check_release.py`. Separately smoke-test the packaged API with synthetic data; record the revision, results and gaps.