---
name: intelli-verify-app
description: Verify Intelli through its offline pages, Storybook, command-line tools or isolated Compose installation. Use for regression checks, acceptance scenarios and release rehearsals.
---

# Verify Intelli

Identify the revision or working diff, expected behavior and relevant [repository checks](../../../README.md#development). Use synthetic fixtures, fresh browser profiles and isolated storage. For an OpenSpec change, pair observed outcomes with the scenarios using [verify-change](../openspec-verify-change/SKILL.md).

Run commands from the repository root. Select the checks that exercise the changed behavior.

| Area | How to verify |
| --- | --- |
| TypeScript and UI | Run `npm run typecheck` for TypeScript. For UI changes run `npm run build` and `npm run test:browser`. Inspect regenerated pages for unexpected changes. |
| Today and Decision review | Open the rebuilt pages offline. Check the relevant source states, dated decisions and navigation back to saved research. Compare the requested layout with [DESIGN.md](../../../doc/DESIGN.md) on phone and desktop widths. |
| Filing research | Run `node tests/intake.ts`, `node tests/ownership.ts` or `python3 -m unittest -v test_filing_fetch` as applicable. Check saved state after reload and the exported brief when affected. |
| Ontology | Run `node tests/ontology.ts` and inspect the relevant dated output of `node ontology/review.ts YYYY-MM-DD` using a date from the [fixture walkthrough](../../../ontology/README.md). |
| Docker Compose and native MCP | Run `node --test tests/compose.ts`, then `node tests/self-host.ts` with Docker and Chromium. Repeat with `--model` when checking hybrid search. Verify first claim, anonymous denial, separate browser and agent credentials, token scopes and revocation, cross-session save and readback, app replacement and persistence. Use a disposable project with unique ports and volumes. Keep private gateways and the live host out of these checks. |
| Sample packaging | Use `python3 -m unittest test_hosted` for catalog isolation. For a release rehearsal, rebuild first and follow the [deployment guide](../../../deploy/README.md) for `python3 scripts/check_release.py`. It uses Docker and updates the local tested-image receipt. |

Report the entry point, inputs, expected and observed results, failures and any untested paths. Distinguish browser emulation from physical device testing. A local release rehearsal leaves private HTTPS and access on real devices unverified.
