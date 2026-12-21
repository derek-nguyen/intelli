---
name: intelli-classify-feature
description: Decide whether an Intelli request adds a product feature, enhances an existing one, restores promised behavior or supports delivery. Use when scoping changes, classifying work or maintaining ROADMAP.md.
---

# Classify an Intelli feature

Read the [roadmap](../../../ROADMAP.md) and [change rules](../../../AGENTS.md#classifying-changes). Check the relevant requirement, proposal or issue and the current workflow. A proposal describes intent. Use the shipped behavior and accepted requirements to establish the baseline.

## Test the outcome

Name the person or downstream client, the task they can perform today and what the change lets them do. Give one observable example that would demonstrate the difference. If the request only names a technology, look for the intended outcome before classifying it.

| Finding | Classification | Roadmap action |
| --- | --- | --- |
| Someone gains a distinct task, decision or integration they can use independently. | New feature | Add a short title and the outcome. |
| An existing workflow gains a meaningful option, supported case or guarantee. | Enhancement | Update its existing entry. Split it out only when it serves a distinct user need. |
| The requested outcome is already promised and the implementation falls short. | Fix | Track the regression against that promise. Flag the affected feature if blocked. |
| Only packaging, operations, tooling, presentation or implementation changes. | Supporting work | Keep details in tasks or a runbook. Surface a dependency or decision under the affected feature if it changes delivery. |
| A supported behavior disappears or becomes incompatible. | Removal or breaking change | Update the affected entry and link migration guidance. Classify any replacement separately. |

For a mixed request, separate the user outcome from its implementation tasks. If evidence is insufficient, state what is unknown and ask the smallest question that would change the decision. Avoid inventing a feature from a task name.

Decide the commit type and OpenSpec requirement separately using the repository rules. Every feature and every breaking change needs OpenSpec. A contract change can need a spec even when it adds no feature. A PRD's size, a `feat` label or an OpenSpec folder alone cannot establish roadmap eligibility.

## Maintain the roadmap

When planning or implementing a feature, add or update the matching entry in [ROADMAP.md](../../../ROADMAP.md) in the same change. For a question or review, report the classification and proposed placement without editing files.

- Check existing titles and linked specs or GitHub drafts first. Keep one entry per outcome. Use a one-to-three-word title and put scope, status and next steps outside the title.
- Keep active work and blockers first. Name the dependency or decision and what clears it. Reserve **Next up** for agreed priorities and keep unapproved ideas under **Proposals awaiting review**.
- Move a feature to **Available today** once the intended audience can use it and the outcome has been verified. Distinguish sample-only availability from personal data access. Track outstanding release work separately.
- Link the closest supporting spec, proposal, PR or documentation. Preserve the YAML frontmatter, update `last_updated` when content changes and check links. Keep private records and credentials out of the roadmap.

## Intelli examples

- Reading goals and submitting a report through one Composio connection changes the assistant workflow. Combining the web and app containers is supporting work. Renewing an existing grant is an operational decision.
- Restoring a lost shortlist after reload is a fix. Sharing it across devices adds a capability. An extra sort option enhances the existing shortlist.
- Removing a supported API field requires a breaking-change spec even if no replacement ships.
