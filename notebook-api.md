# Personal notebook API

The agent organizes original thoughts around questions. It can suggest that your view has changed, give a reason, and cite the thoughts that led to its suggestion. You and the agent read the same proposal. The reviewer can approve it or return feedback. Each approved version stays available with its original evidence.

## Run locally

The service uses Python 3.9+ and SQLite from the standard library. Choose two distinct random tokens. The example below generates them in the terminal where you start the server.

```sh
export INTELLI_AGENT_TOKEN="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
export INTELLI_REVIEW_TOKEN="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
printf 'Reviewer token for this session: %s\n' "$INTELLI_REVIEW_TOKEN"
python3 notebook_api.py
```

Give the agent its own token in a separate environment. Open [the local review page](http://127.0.0.1:8765/review) and enter the reviewer token from your terminal. The page keeps it in memory until you lock the notebook or reload the page.

On first start the notebook is empty. It stores data in a local SQLite file at `~/.local/share/intelli/notebook.sqlite3`. Set `--db PATH` or `--port PORT` to choose another location or port. The database holds the original text in plaintext. On POSIX systems it requires owner-only access, including when reopening a restored backup. Restarting with new tokens rotates access and preserves the notebook. The API listens on the local machine and works independently of the offline filing desk and your knowledge vault.

## What the agent does

1. **Capture.** Store the person's original words and an optional source reference. Use a stable request ID for each capture. A source is a text label or link supplied by the caller.
2. **Organize.** Read the unfiled inbox. Search existing questions, read the relevant histories, and check prior review feedback. Preserve a tentative idea as an open question. Use the person's own words as evidence for a claimed decision.
3. **Propose.** Send the complete proposed question, current view, remaining question, a reason, and one or more original thought IDs. For a new question use `base_version: 0`. To revise one, include its ID and current version. A pending proposal is visible to both participants immediately.
4. **Review together.** Inspect the current and proposed views, supporting text, and reason at `/review`. Approving creates one version. Rejecting preserves the proposal and any feedback. The agent can read the feedback and submit a revised proposal with a fresh request ID.

The caller supplies the AI. No model credentials are required by the notebook service. The [OpenAPI contract](notebook.openapi.json) describes the operations, inputs, responses and permissions for a direct HTTP client or a future MCP adapter.

## Endpoints

All `/v1` operations require `Authorization: Bearer <token>`. Send JSON write requests as `application/json`. The agent token can read, capture and propose. The reviewer token also authorizes review decisions.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/v1/session` | Check the supplied token's role and review permission. |
| POST | `/v1/thoughts` | Record an immutable thought with its source. |
| GET | `/v1/thoughts?unfiled=true` | List thoughts without a pending or approved proposal. Rejected-only thoughts return here. Omit the filter for all thoughts. |
| GET | `/v1/thoughts/{id}` | Retrieve the original words. |
| GET | `/v1/questions?q=…` | Find an approved question by title, current view, or open question. |
| GET | `/v1/questions/{id}` | Read its current version, chronological history, and cited thoughts. |
| POST | `/v1/proposals` | Suggest a new question or a versioned change. |
| GET | `/v1/proposals?status=pending` | List pending, approved, rejected, or all proposals. |
| GET | `/v1/proposals/{id}` | Inspect the suggestion, citations, outcome, and reviewer feedback. |
| POST | `/v1/proposals/{id}/review` | Approve or reject, with an optional note. Requires the reviewer token. |

`GET /openapi.json` serves the contract without credentials. Lists return up to 100 items ordered by increasing ID. Follow `next_after` using `?after=ID` until it is null. Start a fresh inbox or status scan from the beginning to pick up older records that became eligible. Both thought and question searches accept `q` for literal substring matching.

## Walk through a proposal

This fictional example shows how a passing observation can become a question worth revisiting. The responses contain the actual IDs to use in each subsequent request.

`POST /v1/thoughts`

```json
{"request_id":"example-capture-1","text":"I liked sketching the repair more than ordering parts.","source":"Weekend journal"}
```

If that returns thought 1, send `POST /v1/proposals`.

```json
{
  "request_id": "example-proposal-1",
  "base_version": 0,
  "title": "Which parts of repair work do I enjoy?",
  "current_view": "Sketching the repair was the enjoyable part this time.",
  "open_question": "Does that hold for my next project?",
  "state": "open",
  "reason": "This is one observation. Keep the broader preference open.",
  "thought_ids": [1]
}
```

Open the pending proposal at `/review`. For a scripted review, send `{"decision":"approve","note":"Yes, keep this open."}` to `POST /v1/proposals/{id}/review` using the reviewer token. Read `question_id` from its response and fetch `GET /v1/questions/{id}` to see the approved view and evidence.

Identical writes can be retried safely, including after a lost response. Reusing a creation request ID for different input, changing a finished review, or approving an outdated version returns HTTP 409. On a version conflict, read the current question and review outcome. A reviewer can reject an outdated proposal, and the agent can submit a new one based on the latest version.

Run the notebook integration tests with `python3 -m unittest -v test_notebook_api`. To exercise the human review page against the live API, use `node --test tests/notebook.mjs` with the [browser test setup](README.md#development). Both use temporary databases and loopback HTTP.
