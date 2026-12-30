import { test } from 'node:test';
import assert from 'node:assert/strict';
import { docsOnly, retrievalImpact, scope } from '../scripts/ci-scope.ts';

const base = 'a'.repeat(40);
const row = (path:string, meta='100644 100644 aabb ccdd M') => ':' + meta + '\0' + path + '\0';
test('only regular documentation files qualify', () => {
  assert.ok(docsOnly(row('ROADMAP.md')+row('doc/notes.md')+row('openspec/changes/example/.openspec.yaml')+
    row('openspec/changes/example/specs/kb/spec.md','000000 100644 0000 abcd A')));
  for (const change of ['', 'truncated',row('src/data.ts'),row('doc/design/system.html'),
      row('.github/workflows/check.yml'),row('package-lock.json'),row('doc/notes.md\n'),
      row('doc/notes.md','100644 120000 aabb ccdd T'),row('doc/notes.md','100644 100755 aabb ccdd M'),
      row('tests/a.ts','100644 000000 abcd 0000 D')+row('doc/a.md')]) {
    assert.equal(docsOnly(change),false);
  }
});
test('retrieval impact accepts regular additions, modifications and deletions', () => {
  const add = '000000 100644 0000 abcd A';
  const remove = '100644 000000 abcd 0000 D';
  for (const path of ['README.md', 'ROADMAP.md', 'doc/notes.md', 'doc/design/guide.md',
      'openspec/changes/example/.openspec.yaml', 'openspec/changes/example/specs/kb/spec.md',
      'openspec/specs/kb/spec.md', 'src/design-system.css', 'src/ui/card/card.module.css']) {
    for (const change of [row(path, add), row(path), row(path, remove)]) {
      assert.equal(retrievalImpact(change), 'standard', path);
    }
  }
  for (const path of ['tests/ci-scope.ts', 'tests/retrieval/nested/ranking.test.ts',
      'scripts/vault-compatibility.ts']) {
    for (const change of [row(path, add), row(path), row(path, remove)]) {
      assert.equal(retrievalImpact(change), 'targeted', path);
    }
  }
  assert.equal(retrievalImpact(row('README.md', `100644 100644 ${base} ${'b'.repeat(40)} M`)), 'standard');
  assert.equal(retrievalImpact(row('src/app.css', '100644 100644 0001 0002 M')), 'standard');
});

test('retrieval impact uses the highest level across the entire diff in either order', () => {
  const standard = row('README.md') + row('src/ui/card.css');
  const targeted = row('tests/retrieval/check.ts');
  const full = row('server/retrieval/notes.md');
  assert.equal(retrievalImpact(standard), 'standard');
  assert.equal(retrievalImpact(standard + targeted), 'targeted');
  assert.equal(retrievalImpact(targeted + standard), 'targeted');
  assert.equal(retrievalImpact(standard + targeted + full), 'full');
  assert.equal(retrievalImpact(full + targeted + standard), 'full');
  assert.equal(retrievalImpact(targeted + full + standard), 'full');
});

test('retrieval impact defaults to full outside the explicit allowlists', () => {
  for (const path of ['server/README.md', 'server/indexing.ts', 'server/retrieval/ranking.ts',
      'src/index.ts', 'src/ranking.ts', 'src/app.css.ts', 'src/app.scss', 'src/.css',
      'package.json', 'package-lock.json', 'AGENTS.md', '.agents/skills/example/SKILL.md',
      '.github/workflows/check.yml', 'scripts/ci-scope.ts', 'scripts/retrieval-harness.ts',
      'scripts/vault-compatibility.ts.bak', 'tests/fixtures/data.json', 'tests/check.tsx',
      'tests/.ts', 'doc/design/system.html', 'openspec/config.yaml', 'other/README.md',
      'README.MD', 'styles/main.css', 'unknown']) {
    assert.equal(retrievalImpact(row(path)), 'full', path);
  }
});

test('retrieval impact rejects inconsistent modes, object IDs and unsupported statuses', () => {
  for (const meta of [
    `100644 100644 ${base} ${base} M`,
    '100644 100644 0000 abcd A', '000000 100644 aabb abcd A',
    '000000 100644 0000 0000 A', '000000 000000 0000 abcd A',
    '100644 100644 abcd 0000 D', '100644 000000 abcd ccdd D',
    '100644 000000 0000 0000 D', '000000 000000 abcd 0000 D',
    '000000 100644 0000 abcd M', '100644 000000 abcd 0000 M',
    '100644 100644 0000 ccdd M', '100644 100644 aabb 0000 M',
    '100644 120000 aabb ccdd M', '120000 100644 aabb ccdd M',
    '000000 120000 0000 ccdd A', '100755 000000 aabb 0000 D',
    '100644 100755 aabb ccdd M', '160000 160000 aabb ccdd M',
    '100644 100644 aabb ccdd R100', '100644 100644 aabb ccdd C100',
    '100644 100644 aabb ccdd T', '100644 100644 aabb ccdd U',
    '100644 100644 aabb ccdd M100', '100644 100644 aabb ccdd X',
    '100644 100644 xyz1 ccdd M', '100644 100644 AABB ccdd M',
    '100644 100644 abc ccdd M', `100644 100644 ${'a'.repeat(41)} ccdd M`,
    '100644 100644 aabb  ccdd M', '100644 100644 aabb ccdd M ',
    '100644 100644 aabb ccdd M\n', '100644 100644 aabb ccdd',
  ]) {
    assert.equal(retrievalImpact(row('README.md', meta)), 'full', meta);
  }
});

test('retrieval impact rejects unsafe paths and malformed cumulative records', () => {
  for (const path of ['', '/doc/a.md', './doc/a.md', 'doc//a.md', 'doc/./a.md',
      'doc/../README.md', 'doc/.git/config.md', 'src/.GIT/a.css', 'src/../a.css',
      'tests/a/../../check.ts', 'tests//check.ts', 'tests/./check.ts', 'tests/a\\b.ts',
      'doc/a.md\n', 'doc/a\rb.md', 'src/a\tb.css', 'tests/a\u0001b.ts', 'doc/a b.md']) {
    assert.equal(retrievalImpact(row(path)), 'full', JSON.stringify(path));
  }
  const valid = row('tests/check.ts');
  const docsChange = row('README.md');
  assert.equal(retrievalImpact(''), 'full');
  for (const malformed of ['\0', 'truncated', docsChange.slice(0, -1),
      ':100644 100644 aabb ccdd M\0', '100644 100644 aabb ccdd M\0README.md\0',
      docsChange + '\0', docsChange + docsChange, row('doc/a.md\0doc/b.md'),
      row('doc/a.md', '100644 100644 aabb ccdd R100') + 'doc/b.md\0',
      row('README.md', '100644 100644 0000 ccdd M')]) {
    assert.equal(retrievalImpact(malformed), 'full');
    assert.equal(retrievalImpact(valid + malformed), 'full');
    assert.equal(retrievalImpact(malformed + valid), 'full');
  }
});

test('retrieval classifications do not broaden the existing docs lane', () => {
  for (const path of ['src/ui/card.css', 'tests/retrieval/check.ts', 'scripts/vault-compatibility.ts']) {
    const change = row(path);
    assert.equal(docsOnly(change), false);
    assert.equal(scope('pull_request', 'refs/heads/main', base,
      (...args) => args[0] === 'diff' ? change : base), undefined);
  }
  const change = row('doc/notes.md');
  assert.equal(docsOnly(change), true);
  assert.equal(scope('pull_request', 'refs/heads/main', base,
    (...args) => args[0] === 'diff' ? change : base), base);
});

test('checks the whole branch and fails closed for unknown or unavailable bases', () => {
  const git = (...args:string[]) => args[0] === 'diff' ? row('README.md') : base;
  for (const event of ['merge_group','pull_request','push']) assert.equal(scope(event,'refs/heads/main',base,git),base);
  assert.equal(scope('push','refs/heads/feature','0'.repeat(40),git),base);
  assert.equal(scope('push','refs/heads/main','0'.repeat(40),git),undefined);
  assert.equal(scope('push','refs/heads/topic',base,(...args) => args[0]==='diff'?row('src/index.ts')+row('README.md'):base),undefined);
  assert.equal(scope('merge_group','',base,()=>{throw Error('shallow')}),undefined);
  assert.equal(scope('workflow_dispatch','',base,git),undefined);
});
test('a runtime revert on a docs branch still gets the full pipeline', () => {
  const previous = 'b'.repeat(40);
  const git = (...args:string[]) => {
    if (args[0] !== 'diff') return base;
    return args.includes(previous) ? row('src/main.ts') : row('ROADMAP.md');
  };
  assert.equal(scope('push','refs/heads/topic',previous,git),undefined);
  assert.equal(scope('push','refs/heads/topic','invalid',git),undefined);
  assert.equal(scope('push','refs/heads/topic','0'.repeat(40),git),base);
  assert.equal(scope('push','refs/heads/topic',previous,(...args)=>args[0]==='diff'?row('README.md'):base),base);
});
