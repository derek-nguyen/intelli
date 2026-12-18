---
name: intelli-review-code
description: Review an Intelli diff or pull request for bugs, regressions, privacy issues and missing verification. Use for code review and merge-readiness questions. Keep the review read-only unless changes are requested.
---

# Review Intelli code

Establish the exact base and head or identify the local working diff. Confirm the intended outcome against [repository guidance](../../../AGENTS.md) and relevant OpenSpec scenarios. Check that the classification matches the actual change, especially for behavior changes labeled as maintenance.

Trace changed code through its consumers. Focus on risks the diff can introduce.

- Follow offline and hosted inputs through the build. Check whether a private catalog or restricted record can enter public artifacts, links, aggregates or logs.
- Check that workspace navigation, reloads and storage migrations preserve earlier research. Look for changes to file names, storage keys and origin assumptions.
- For calculations and data links, apply [ontology review](../intelli-ontology-review/SKILL.md). Trace duplicate payments, visibility at the time of a decision and missing inputs where relevant.
- Compare tests and CI with the base for weakened checks. Confirm the tested revision and use [Intelli verification](../intelli-verify-app/SKILL.md) for focused reproduction when helpful.

Lead with findings ordered by impact. Give each a file and line, triggering condition, consequence, evidence and smallest useful correction. Distinguish regressions from existing issues and untested risks. If no actionable findings emerge, say what was checked and what remains uncertain. Return the review to the requester unless they authorize posting it elsewhere.
