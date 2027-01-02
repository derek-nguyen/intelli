# Intelli releases

The [changelog](../CHANGELOG.md) describes changes for people. The [release history](../releases.json) maps stable release versions to exact production commits, newest first. [GitHub Releases](https://github.com/derek-nguyen/intelli/releases) provides a public tag and notes for each published version. The operator keeps private approval, image, verification and recovery evidence separately.

The first recorded version, v0.1.0, labels the production build that predates this tooling. The application and the private sample continue to identify builds by full Git commit. The private npm manifest identifies build dependencies. Publishing a release leaves the running application unchanged.

## Production handoff

After every production deployment or rollback, include a **GitHub release** decision in the handoff. Record it with the full running commit in the existing private deployment record. Deployment approval alone does not authorize tagging or publication.

1. Verify the running revision against the approved build. Compare that commit with the release history, remote tags, drafts and published GitHub releases. A `SYNCED` deployment can still be unpublished.
2. If the commit already has a verified immutable release, link it and reuse its version. If verification fails or records conflict, report **blocked**, explain what needs checking and leave tags untouched.
3. Otherwise summarize what changed since the last published version. Recommend a version and explain the increment, or recommend deferral for operational changes. If the owner has not already decided for this revision, ask **“Publish this revision now or defer?”** Include any existing draft. Record **awaiting decision** until the owner answers.
4. If deferred, record the reason and when to revisit it. If authorized, follow [Version and publish](#version-and-publish) for that exact commit and record the verified release link. Recheck the target before publishing, especially if production has moved.

## Decide whether to release

Work from a clean checkout with full history and Node 24. Keep user-facing changes under Unreleased. Keep operational notes separate. Group compatible changes into a release when useful. Expedite a fix for a material regression. Choose urgency based on observed impact.

```sh
node scripts/release.ts impact
node scripts/release.ts next patch
node scripts/release.ts check
node --test tests/releases.ts
```

The local comparison defaults to the most recent recorded source revision and HEAD. Pass two full commit IDs after `impact` to inspect a different deployment and destination. Komodo compares the independently approved deployment with GitHub main. The public version label comes from an exact stable tag on the running commit. A missing or ambiguous tag leaves the label unavailable.

- **PENDING_RELEASE** means the net diff includes runtime, packaging, dependency, deployment or unrecognized inputs. Review the changes before scheduling a release.
- **OPERATIONAL_ONLY** means the source advanced with no net change to deployed inputs. Documentation, tests, CI, contributor instructions and release bookkeeping usually fall here. Apply any infrastructure changes independently.
- **SYNCED** requires a matching approved build and clean current checkout. **DRIFT** and **UNKNOWN** take precedence over pending work. Investigate those first. Check local status independently.

The [classifier](../scripts/release-impact.ts) counts first-parent integrations once, including squash merges and direct commits. A change touching both categories counts once as deployable. File counts use the complete endpoint diff with both sides of renames. Reverts can leave zero deployable files despite earlier deployable commits. Over 64 integrations, only the total and net file counts are reported. When changing these rules, test a reviewed copy before updating the operator installation outside the moving checkout.

## Version and publish

1. Follow [the deployment policy](../AGENTS.md#github-main-and-production-releases) and the private runbook. Verify the active release and exact approval, including after rollback. A rollback to a published commit reuses its existing version.
2. Choose one stable [Semantic Versioning](https://semver.org/spec/v2.0.0.html) increment. Use patch for compatible fixes and optimizations, minor for compatible capabilities and major for incompatible changes to supported APIs, data formats or workflows. During 0.x development document incompatibilities explicitly. Use `next minor` or `next major` to preview other increments. Operational changes alone require no new version.
3. In a review branch prepend the version without the v prefix, full verified SHA and UTC release date to releases.json. Move only the included changes from Unreleased into a matching dated changelog section. Keep newer changes above it. Check the notes with `node scripts/release.ts notes v0.1.0`, substituting the intended tag. Validate and merge through CI. Never move a published tag or rewrite its source mapping.
4. Run **Draft GitHub release** on main with the matching tag and full production SHA. The workflow targets the recorded commit, which may precede the metadata merge. It creates a draft only. Inspect current drafts and tags before retrying an interrupted operation.
5. Check the draft against the verified commit and ensure immutable releases are enabled. Review all public notes and any assets for privacy. Keep host paths, private records, credentials and backups out of GitHub. Publish with owner authorization, then verify the immutable flag and the peeled tag commit against the approved SHA. Confirm Komodo reports the correct version on its next check. Retain the release and recovery records under the operator policy.

## Optional self-hosted runtime

The standard [Compose installation](../deploy/README.md) builds from the public checkout. Publishing an image is an independent, manual action. After authorization for a published immutable GitHub release containing the root Compose file, use **Publish self-hosted runtime** on main with that release tag. It checks the source mapping, builds a Linux amd64 image, tests that image as both app and worker, and publishes the versioned tag to GHCR. No deployment runs. Verify package visibility, anonymous pull and the reported digest before advertising availability.

To use a published version with the matching checkout, pull the reviewed image by digest. Set `INTELLI_RUNTIME_IMAGE` to that same full image reference and `INTELLI_PULL_POLICY=never` in the installation environment before running `docker compose up -d --no-build`. The checkout supplies the Compose file and database initialization script.
