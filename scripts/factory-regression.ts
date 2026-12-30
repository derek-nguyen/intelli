import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { run } from 'node:test';

const [phase, fixture] = process.argv.slice(2);
assert(phase === 'red' || phase === 'green', 'Expected red or green');
assert(/^tests\/regression\/[a-z0-9][a-z0-9-]{0,63}\.ts$/.test(fixture), 'Invalid regression test path');

const name = 'factory regression';
const path = resolve(fixture);
let count = 0;
let matched = false;
for await (const event of run({ files: [path], timeout: 60_000 })) {
  if (event.type !== 'test:pass' && event.type !== 'test:fail') continue;
  count++;
  const test = event.data;
  if (test.file !== path || test.name !== name || test.nesting !== 0 || test.skip || test.todo) continue;
  if (event.type === 'test:pass') {
    matched = phase === 'green';
    continue;
  }
  const error = event.data.details.error as Error & { failureType?: string; cause?: unknown };
  matched = phase === 'red' && error.failureType === 'testCodeFailure' &&
    error.cause instanceof Error && 'code' in error.cause && error.cause.code === 'ERR_ASSERTION' &&
    ('operator' in error.cause && error.cause.operator === 'rejects'
      ? error.cause.message === 'Missing expected rejection: ' + name
      : error.cause.message.split('\n')[0] === name);
}
assert.equal(count, 1, 'Expected exactly one regression test result');
assert(matched, phase === 'red'
  ? 'Baseline must fail the marked assertion in the single factory regression test. Check the assertion message and setup.'
  : 'The single factory regression test must run and pass on the candidate.');
console.log(`Verified ${phase} for ${fixture}`);
