import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('requires the same test to fail by assertion on the base and pass on the candidate', () => {
  const directory = mkdtempSync(join(tmpdir(), 'intelli-regression-'));
  const fixture = 'tests/regression/example.ts';
  const runner = fileURLToPath(new URL('../scripts/factory-regression.ts', import.meta.url));
  try {
    mkdirSync(join(directory, 'tests/regression'), { recursive: true });
    writeFileSync(join(directory, fixture), `
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { value } from './value.ts';
      test('factory regression', () => assert.equal(value, 2, 'factory regression'));
    `);
    const verify = (phase: 'red' | 'green', success: boolean) => {
      const result = spawnSync(process.execPath, [runner, phase, fixture], {
        cwd: directory, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: directory },
      });
      assert.equal(result.status, success ? 0 : 1, result.stderr);
    };
    const source = join(directory, 'tests/regression/value.ts');
    verify('red', false);
    writeFileSync(source, 'export const value = 1;');
    verify('red', true);
    verify('green', false);
    writeFileSync(source, 'export const value = 2;');
    verify('red', false);
    verify('green', true);
    writeFileSync(join(directory, fixture), "import { test } from 'node:test'; test.skip('factory regression', () => {});");
    verify('green', false);
    writeFileSync(join(directory, fixture), `
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      test('factory regression', () => assert.fail('unrelated assertion'));
    `);
    verify('red', false);
    const rejection = (expression: string, message = 'factory regression') => {
      writeFileSync(join(directory, fixture), `
        import assert from 'node:assert/strict';
        import { test } from 'node:test';
        test('factory regression', async () => {
          await assert.rejects(${expression}, /changed/, '${message}');
        });
      `);
    };
    rejection('Promise.resolve(1)');
    verify('red', true);
    verify('green', false);
    rejection("Promise.reject(Error('changed'))");
    verify('green', true);
    verify('red', false);
    rejection("Promise.reject(Error('unrelated'))");
    verify('red', false);
    rejection('Promise.resolve(1)', 'unrelated');
    verify('red', false);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
