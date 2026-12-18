# Intelli development

Use the project-local [OpenSpec skills](.agents/skills/openspec/SKILL.md) for feature work. Start from the repository root with Node.js 22.20+ and run `npm ci` on a fresh checkout. Use `npx --no-install openspec` wherever a skill says `openspec`, or add `$PWD/node_modules/.bin` to the current shell's PATH. No global install or repeat initialization is needed.

- Check `npx --no-install openspec list` for work in progress. Read the relevant change and existing specifications before editing.
- Use `$openspec-propose` for a new feature. Keep proposed behavior under `openspec/changes/` until implemented. Use synthetic examples and keep credentials and personal records out of specs.
- Use `$openspec-apply-change` when asked to implement. Check each scenario against the running app with `$openspec-verify-change` and the [repository tests](README.md#development). Archive completed changes with `$openspec-archive-change`.
- Run `npx --no-install openspec validate --all --strict --no-interactive` after changing specs. This checks document structure. Test the behavior separately.
