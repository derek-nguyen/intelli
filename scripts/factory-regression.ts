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
    error.cause.message.split('\n')[0] === name;
}
assert(count === 1 && matched, `The single regression test did not show the expected ${phase} result`);
console.log(`Verified ${phase} for ${fixture}`);
