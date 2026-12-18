---
name: intelli-implement-change
description: Implement an Intelli feature, fix or maintenance change. Use alongside the applicable OpenSpec workflow for behavior changes. Skip planning-only and review-only requests.
---

# Implement an Intelli change

Start from the [classification rules](../../../AGENTS.md#classifying-changes). Identify the intended outcome and the existing behavior that must survive. For an active OpenSpec change, follow [apply-change](../openspec-apply-change/SKILL.md) and use its tasks and scenarios. For a defect, reproduce the failure against the existing contract and add a regression check where it will catch the failure.

Follow the affected path through source, consumers and build outputs. Choose the checks that match the change.

- **Workspaces.** Edit the React source and shared styles. Exercise reusable states in Storybook and the offline guide. Edit the guide in `src/guide.html` and `src/guide.ts`. Rebuild generated pages instead of patching bundled scripts.
- **Research.** Preserve saved shortlist and excerpt behavior at the original file location. Check the standalone page and embedded fragment when changing shared filing code. Keep the offline catalog out of the hosted sample.
- **Decisions.** Use [ontology review](../intelli-ontology-review/SKILL.md) for changes to identity, links, source access or actions. Check an example where evidence is missing, stale or restricted.
- **Tooling.** Exercise the real command or hook with a valid input and a relevant failure. Keep changes to developer tooling separate from app behavior.

Use [Intelli verification](../intelli-verify-app/SKILL.md) to check the affected paths. Report what changed, the checks run and outstanding gaps. Preserve unrelated work. Commit, publish or deploy only within the user's request.
