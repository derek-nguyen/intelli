# Private deployment design

## Context

The Python build inlines scripts, including the research catalog and its review notes, into both SEC Filing Analysis outputs. Browser storage belongs to the origin that saved it. The personal VPS already runs private Compose services behind Tailscale Serve.

## Goals / Non-Goals

Use one release and one stable HTTPS origin across Intelli's five domains. Keep the first release stateless on the server. A browser can still save a local shortlist. No account connection, data migration or new application framework is needed for this release.

## Decisions

### Ship only reviewed static files

Start with the existing SEC Filing Analysis tool as a packaging test. Give the hosted target its own clean output directory and substitute synthetic catalog entries, reviews and safe links before rendering. Never fall back to the offline catalog. Hiding links in the UI would leave the original data in the HTML. Pass only the approved output and packaging files to the image build. Keep the existing offline paths and storage key intact.

Add Today and an ontology walkthrough to that release only when their own sample pages exist and pass the same checks. Keep relative links within the hosted origin. Any LinkML generation or validation belongs in the build.

### Reuse the private VPS

Run a pinned static server image with the release assets in one Compose project under `/docker/personal/intelli`. Keep the template in Git and the installed configuration on the host. Publish the container port to loopback only. Route a dedicated Tailscale Serve HTTPS listener to it and restrict access to the intended owner. Check effective grants, including broader existing rules. Avoid public ingress and changes to unrelated routes. Retain the same hostname and port across upgrades to preserve browser storage.

### Promote the tested image

Use GitHub Actions to run the offline suite, hosted browser tests and package checks. Identify the build by commit and record its immutable image digest. Promote that exact digest after explicit approval. Keep the prior digest available. Automatic deployment on every push would make a passing build sufficient to change the personal service.

### Add server components as needs arise

| Stage | Trigger | Proposed additions |
| --- | --- | --- |
| Private sample | Try a reviewed build across devices | Static hosting only |
| Personal records | Save shared state across devices or read real sources | One modular Next.js and TypeScript app with a server API, reviewed OIDC sign-in and server-side authorization. Use PostgreSQL for durable Intelli records, with encrypted off-host backups and tested restores. |
| Scheduled updates | An approved source needs recurring refresh | A scoped connector run by shared Prefect, with source permissions and freshness checks |

Keep the five domains in one application with a shared ontology. Separate deployments per domain would complicate cross-domain reviews. Each later stage needs its own change. Network access alone grants no permission to read private records. Before introducing state, plan schema migration and data recovery separately from image rollback.

## Risks / Trade-offs

- A static bundle exposes every included byte to its readers. Test the package and every image layer with synthetic markers for excluded inputs.
- Switching origins can make research appear missing. Show a browser-local storage notice and retain the direct offline entry point. No automatic sync or import occurs.
- A single VPS can be unavailable. Preserve offline operation and verify it independently.

## Migration Plan

1. Test the candidate and rollback in isolation. Supply the Compose template and operator runbook with the release.
2. For an approved rollout, inspect current listeners and access rules, validate Compose configuration and start only Intelli. Verify loopback health before enabling the private route.
3. Check the release identifier, a sample interaction and denial from an unauthorized client. Record the deployed digest and checks in the host changelog.
4. On failure, restore the prior digest and repeat the checks. On a failed first release or an access leak, withdraw Intelli's route and stop its service. Leave other routes and offline data intact.
