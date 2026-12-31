import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const lines = readFileSync(process.argv[2], 'utf8').trimEnd().split(/\r?\n/);
const expected = [
  'auth',
  'denials',
  'preview',
  'capture',
  'correction',
  'revocation',
  'conflict',
  'cleanup',
];
assert.deepEqual(
  lines.filter((l) => l.startsWith('WRITE ')).map((l) => l.split(' ')[1]),
  expected,
  'Incomplete write exercise',
);
assert.equal(lines.at(-1), 'WRITE-COMPLETE 8/8');
console.log('PASS independently checked all 8 write groups and completion marker');
