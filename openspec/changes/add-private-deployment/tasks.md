# Private deployment tasks

## 1. Build a separate hosted sample

- [x] 1.1 Add and document a hosted build target with synthetic catalog data and reviews. Verify that missing sample inputs fail the build and that running it leaves both offline outputs unchanged.
- [x] 1.2 Show the sample label and browser storage notice. Use Playwright at desktop and phone widths to verify separate hosted profiles, reload persistence and the original offline shortlist with networking disabled.

## 2. Package and test the release

- [x] 2.1 Add a minimal static image and Compose template with a loopback binding and release identifier. Run `docker compose config --quiet` and verify the sample page, version and listener in isolation.
- [x] 2.2 Add synthetic markers to excluded fixture inputs. Test that distributed files and image layers contain neither those markers nor private catalog URLs, and that excluded paths disclose no data over HTTP.
- [x] 2.3 Add GitHub Actions checks for the README regression suite, hosted browser tests and image checks. Document how to promote a tested digest and verify that failed checks or missing approval leave the current release unchanged.

## 3. Rehearse and release

- [x] 3.1 Document first deployment, access checks, recovery and removal of the dedicated route. Rehearse a broken replacement and rollback in isolation. Verify the prior release and saved shortlist at the same origin.
- [ ] 3.2 On approved rollout, check current ports, routes and effective grants. Install the tested digest under the personal Compose project and enable private HTTPS. Verify matching versions and sample interaction on authorized phone and laptop, denial from unauthorized and external clients, and no direct remote port access. Record the digest, results and recovery reference in the host changelog.
