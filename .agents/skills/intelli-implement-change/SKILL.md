---
name: intelli-implement-change
description: Implement an Intelli feature, fix, Docker Compose or self-hosting change. Use alongside the applicable OpenSpec workflow for behavior changes. Skip planning-only and review-only requests.
---

# Implement an Intelli change

Start from the [classification rules](../../../AGENTS.md#classifying-changes). Identify the intended outcome and the existing behavior that must survive. For an active OpenSpec change, follow [apply-change](../openspec-apply-change/SKILL.md) and use its tasks and scenarios. For a defect, reproduce the failure against the existing contract and add a regression check where it will catch the failure.

Follow the affected path through source, consumers and build outputs. Choose the checks that match the change.

- **Workspaces.** Edit the React source and shared styles. Exercise reusable states in Storybook and the offline guide. Edit the guide in `src/guide.html` and `src/guide.ts`. Rebuild generated pages instead of patching bundled scripts.
- **Research.** Preserve saved shortlist and excerpt behavior at the original file location. Check the standalone page and embedded fragment when changing shared filing code. Keep the offline catalog out of the hosted sample.
- **Decisions.** Use [ontology review](../intelli-ontology-review/SKILL.md) for changes to identity, links, source access or actions. Check an example where evidence is missing, stale or restricted.
- **Tooling.** Exercise the real command or hook with a valid input and a relevant failure. Keep changes to developer tooling separate from app behavior.

Use [Intelli verification](../intelli-verify-app/SKILL.md) to check the affected paths. Report what changed, the checks run and outstanding gaps. Preserve unrelated work. Commit, publish or deploy only within the user's request.

## Docker Compose

1. Read [the architecture](../../../doc/architecture.md) and [deployment guide](../../../deploy/README.md). Inspect the existing services before introducing a runtime dependency.
2. Edit only [compose.yaml](../../../compose.yaml) for self-hosting. Keep the project name `intelli`. Put request handling in `app`, asynchronous jobs in `worker` and persistent state in `db`. Keep credentials scoped to the process that needs them. Use `service:db` for the shared network.
3. A new operator runs `docker compose up -d` from the public checkout. Keep schema setup, credentials and model provisioning automatic, web and MCP in one app, and agent token management in Settings. Never require a host script, .env file, private registry, external gateway, proxy or second checkout for the default path. Keep optional settings in the installation environment. Do not add a second Compose file, overlay, per-user project or service tied to an external container ID. Use service-specific commands to update independently. Disposable tests must use isolated names, data and ports and clean up only their own resources.
4. Run `node --test tests/compose.ts` and `node tests/self-host.ts` with a clean installation. Exercise affected services and app replacement in isolation. Verify database identity, worker continuity, owner-only access and rollback. Update the single architecture guide, setup and migration steps together. If service boundaries must change, document the decision in OpenSpec and update the guard in the same review.
