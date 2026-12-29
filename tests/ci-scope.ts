import { test } from 'node:test';
import assert from 'node:assert/strict';
import { docsOnly, scope } from '../scripts/ci-scope.ts';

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
