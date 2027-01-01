---
name: intelli-prepare-pr
description: Draft, revise or prepare to publish an Intelli pull request from the actual diff and verification evidence. Use Intelli's bundled PR template even when a shared engineering plugin is installed.
---

# Prepare an Intelli pull request

Read [the PR template](assets/pr-description.md) from this skill. It is the source of truth for Intelli PR bodies. Use all sections in template order and replace the comments with facts. Omit attribution, independent-review boilerplate and generated signatures. Keep genuine contributor credit intact.

## Establish the scope

- Check the requested base, head and current GitHub state. If the work builds on another PR, check whether it has merged before choosing the base. Describe the dependency if the PR is stacked.
- For committed changes, inspect the three-dot diff against the target branch. For local drafts also inspect staged, unstaged and untracked files and distinguish those from what has been pushed.
- Use the [repository classification](../../../AGENTS.md#classifying-changes) for the title. Link the relevant OpenSpec change when applicable. Use synthetic examples and keep private records, credentials and local-only paths out of the body.
- After **What changed**, explain **Technical design decisions**, then **Tradeoffs**. Ground both in the diff and supporting evidence. For proposals, distinguish the proposed approach from choices still open. If the change makes no technical decision or has no material tradeoff, say so briefly in the relevant section.
- Match test results to the revision exercised. Explain any gaps. Distinguish offline browser tests, isolated release rehearsals and real deployment checks.

## Deliver

For a draft in chat, return the title and filled body. For a targeted edit to an existing description, preserve unrelated content and PR state. When asked to publish, default a new PR to draft, then verify its URL, base, head and draft state. Writing a description alone grants no permission to push, publish, mark ready or merge.
