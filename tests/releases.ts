import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { impact, operational, versionTag } from '../scripts/release-impact.ts';
import { bump, validate } from '../scripts/release.ts';

const a = 'a'.repeat(40), b = 'b'.repeat(40);

test('stable bumps reset lower components and reject malformed versions', () => {
  assert.equal(bump('0.9.9', 'minor'), '0.10.0');
  assert.equal(bump('1.9.9', 'patch'), '1.9.10');
  assert.equal(bump('0.9.9', 'major'), '1.0.0');
  for (const bad of ['v1.0.0', '01.1.1', '1.2', '-1.0.0', '1.0.0-rc', '1.0.0+test']) assert.throws(() => bump(bad, 'minor'));
  assert.throws(() => bump('1.0.0', 'other'));
});

test('notes are exact, dated, newest first and exclude pending work', () => {
  const latest = { version: '0.1.1', date: '2026-03-01', revision: b };
  const first = { version: '0.1.0', date: '2026-02-01', revision: a };
  const log = '# Changes\n## [Unreleased]\n- Pending\n## [0.1.1] - 2026-03-01\n- Fix\n## [0.1.0] - 2026-02-01\n- First';
  assert.equal(validate([latest, first], log)[0].notes, '- Fix');
  assert.throws(() => validate([latest, first], log.replace('- Fix', '')));
  assert.throws(() => validate([latest, first], log.replace('03-01', '03-02')));
  assert.throws(() => validate([{ ...latest, revision: a }, first], log));
  assert.throws(() => validate([{ ...latest, version: '0.1.3' }, first], log.replace('0.1.1', '0.1.3')));
  assert.throws(() => validate([{ ...latest, date: '2026-02-30' }], log));
  assert.throws(() => validate([first, latest], log));
});

test('conservative operational rules and stable tag lookup', () => {
  for (const p of ['AGENTS.md', 'CHANGELOG.md', 'doc/page.md', 'tests/k.ts', '.github/workflows/test.yml',
    'scripts/release.ts', 'releases.json', 'scripts/benchmark-scan.ts', 'openspec/specs/example.md']) assert(operational(p), p);
  for (const p of ['server/retrieval.ts', 'src/ui/Workspace.tsx', 'deploy/api.Dockerfile', 'scripts/goals.ts',
    'scripts/personal-knowledge.ts', 'package-lock.json', 'next/unknown']) assert(!operational(p), p);
  const refs = a + '\trefs/tags/v1.2.3\n' + b + '\trefs/tags/v1.2.3^{}';
  assert.equal(versionTag(refs, a), null);
  assert.equal(versionTag(refs, b), 'v1.2.3');
  assert.equal(versionTag(a + '\trefs/tags/v0.1.0', a), 'v0.1.0');
  assert.equal(versionTag(refs + '\n' + b + '\trefs/tags/v2.0.0', b), null);
  assert.equal(versionTag(a + '\trefs/tags/v0.1.0-rc', a), null);
});

test('Git history counts integrations once, includes deletions and uses net deployment impact', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'release-impact-'));
  const git = (...args: string[]) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'user.name=Example',
    '-c', 'user.email=test@example.invalid', ...args], { cwd, env: { PATH: process.env.PATH, HOME: cwd, GIT_CONFIG_NOSYSTEM: '1' },
    encoding: 'utf8', stdio: 'pipe' }).replace(/\n$/, '');
  const commit = (subject: string) => {
    git('add', '-A');
    git('commit', '-qm', subject);
    return git('rev-parse', 'HEAD');
  };
  try {
    git('init', '-q', '-b', 'main');
    writeFileSync(join(cwd, 'app'), 'one');
    const base = commit('baseline');
    assert.equal(impact(git, base, base).kind, 'CURRENT');
    writeFileSync(join(cwd, 'README.md'), 'documentation');
    const docs = commit('docs (#2)');
    assert.equal(impact(git, base, docs).kind, 'OPERATIONAL_ONLY');
    git('switch', '-qc', 'feature');
    writeFileSync(join(cwd, 'app'), 'two');
    commit('feature');
    writeFileSync(join(cwd, 'README.md'), 'updated documentation');
    commit('instructions');
    git('switch', '-q', 'main');
    git('merge', '--no-ff', '-qm', 'Merge pull request #3 from example/feature', 'feature');
    const merged = git('rev-parse', 'HEAD');
    const info = impact(git, base, merged);
    assert.deepEqual([info.kind, info.deployable, info.operational], ['DEPLOYABLE', 1, 1]);
    assert.deepEqual(info.changes?.map(c => c.pr), [3, 2]);
    assert.throws(() => impact(git, merged, base));
    git('mv', 'app', 'NOTES.md');
    assert.equal(impact(git, merged, commit('rename into docs')).kind, 'DEPLOYABLE');
    git('mv', 'NOTES.md', 'app');
    writeFileSync(join(cwd, 'app'), 'one');
    assert.equal(impact(git, base, commit('restore runtime')).kind, 'OPERATIONAL_ONLY');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
