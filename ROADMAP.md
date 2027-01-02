---
title: Intelli roadmap
description: Current work and priorities for Knowledge Base, Workspace, Goals and Opportunities.
last_updated: "2027-01-02"
---

# Intelli roadmap

## In progress and blocked

| Work | Status | Next step |
| --- | --- | --- |
| [Self-hosting](deploy/README.md) | One Compose command starts the web app, native MCP, worker and PostgreSQL. Owners sign out and manage agent tokens in Settings. Use the browser to refresh any tab. Operators can add [OpenID Connect sign-in](deploy/README.md#optional-openid-connect-sign-in) for the existing owner and keep password recovery. | Verify the first published installation and legacy migration separately. |
| [Knowledge Base](doc/knowledge-base.md) | The [private reader](deploy/library/README.md) supports collections, favorites, recent notes and [permanent IDs](deploy/library/README.md#permanent-note-ids). The [MCP workflow](doc/knowledge-base.md#notes-through-mcp) shares a PostgreSQL collection with this reader. [The private API](doc/architecture.md#knowledge-base-requests) serves current notes and on-demand Markdown downloads. | Roll out [hybrid search](deploy/knowledge/README.md#semantic-indexing) and verify default hybrid results through Composio. Review [full-document editing](openspec/changes/edit-personal-note-text/proposal.md) for saved notes. [Inline diagrams and version restoration](openspec/changes/add-tiptap-note-editor/specs/knowledge-base/spec.md) follow as separate changes. The current editor remains a studio pilot. |
| [Native attachments](https://github.com/derek-nguyen/intelli/pull/106) | In development for Knowledge Base. Owners can add and retrieve files. Agents can transfer a local file through MCP in one command. The complete note and its files survived offline export and a database restore without the original source. | Review the implementation and verify access, previews and recovery on an approved release. |
| [Grant renewal](doc/ontology-api.md#remote-access-through-composio-for-you) | Owner decision pending | Decide separately whether to renew progress reports and change proposals. Reads remain available while the connection is valid. |
| [Access checks](openspec/changes/add-private-deployment/tasks.md) | Private HTTPS and browser checks passed. Owner confirmed denial with Tailscale off. | Verify access on an authorized phone and laptop and denial on an unauthorized tailnet device. |

## Next up

Intelli helps you decide what deserves attention, remember why you chose it and check what happened next. The four features below are listed in priority order.

| Priority | Feature | Outcome | First milestone with personal records |
| --- | --- | --- | --- |
| 1 | **[Knowledge Base](openspec/changes/add-knowledge-base/proposal.md)** | Ask assistants to maintain one searchable collection and illustrate notes with diagrams. Read and edit in Tiptap while retaining history and portable Markdown. The [landing page proposal](openspec/changes/show-recent-knowledge-notes/proposal.md) adds recently changed notes and feedback as you type. | Save a note with its source through an assistant. Find and correct it in another session, inspect its history and export it as Markdown with links intact. |
| 2 | **Workspace** | Create areas such as Business, Finance, Career and Learning. Open **Home** for the top priority, its supporting note and upcoming events. Review commitments by week or area. | Create an area, link an existing project and see a shared task once in Today even when it serves two areas. |
| 3 | **Goals** | Track milestones across areas using dated evidence of income, skills and other progress. | Compare verified income from business ownership with a milestone, trace the gap to its sources and review an assistant’s proposed change. |
| 4 | **Opportunities** | Discover, compare and test ideas against goals. Keep each idea, its sources and its decision history together. | Link a filing to an existing idea, choose a buyer test and revisit the result without counting research as proof of demand. |

### What moves into Intelli

- **Keep personal knowledge independent.** Keep the personal database independent of the separate Git repository. Preserve UUIDs, Markdown and links, verify backup recovery and support agent edits across sessions. Connect the Knowledge Base and SEC shortlist with one record per idea.
- **Link to work managed elsewhere.** Bring personal planning into Workspace. Keep live deals in Notion, engineering work in Linear and GitHub, and original files in Drive. Check whether Google Tasks leaves gaps in a weekly review before moving tasks.
- **Connect specialist tools.** Use Wealthfolio and Trade Journal for investment records and OpenBB for financial research. Show the source and last refresh when available. Use Composio for You for assistant access and keep approval or rejection of proposed changes with the owner.

Before importing personal records, define who can access them, how to revoke access and how to restore them from an encrypted backup. Keep the hosted sample synthetic.

## Proposals awaiting review

| Feature | Proposal | Scope under review |
| --- | --- | --- |
| Workspace | Monarch Money | Inspect balances and transactions in a temporary, read-only Finance session. |
| Opportunities | [News feed](https://github.com/derek-nguyen/intelli/pull/10) | See headlines relevant to goals and watched companies in Home and Composio. |

## Available today

The hosted studio uses synthetic records. One Composio connection supports six [assistant views](doc/ontology-api.md#assistant-walkthrough) and, with permission, progress reports and change proposals. See the [single-project deployment guide](deploy/studio.md) for studio deployment.

- **Knowledge Base** — Browse and download notes through the owner-only [private reader](deploy/library/README.md). Use the [MCP tools](doc/knowledge-base.md#notes-through-mcp) to save, find and revise notes across sessions. The synthetic [Tiptap note view](doc/knowledge-base.md#tiptap-note-view) supports diagrams and version restoration.
- **Workspace** — Use the section bar and local links to switch views. Open [Home](today.html) offline for sample priorities, elapsed appointment times and the next event. In the [local synthetic pilot](README.md#private-workspace), group projects by area, review Today or Week and decide [assistant suggestions](doc/ontology-api.md#workspace-through-one-connection). The isolated hosted pilot uses synthetic data.
- **Goals** — Compare sample [income milestones and skills](review.html#goals). Use [local Goals](doc/ontology-api.md#start) to track milestones, record progress and explicitly approve or reject proposed changes. Refresh a conflicting request without losing the reason.
- **Opportunities** — Compare findings in [SEC Filing Analysis](README.md#sec-filing-analysis) and track changes to income targets across dates in [Decision review](review.html).

## Maintaining this roadmap

Use the [feature classification skill](.agents/skills/intelli-classify-feature/SKILL.md) to place views, sources and enhancements under the feature they serve. Add a short feature title only when someone can accomplish a distinct task that falls outside the existing four. Keep release tasks and pending decisions in the status table above.
