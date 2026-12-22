import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Install only the approved base's locked dependencies. Run the proposed code without
// credentials or networking and with the exact reviewed source mounted read-only.
export function checkPatch(root: string, base: string, patch: string) {
  const dir = mkdtempSync(join(tmpdir(), 'intelli-check-'));
  try {
    const cmd = (program: string, args: string[], input?: string) =>
      execFileSync(program, args, {
        cwd: dir,
        input,
        encoding: 'utf8',
        timeout: 240000,
        maxBuffer: 2 * 1024 * 1024,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    cmd('git', ['clone', '--quiet', '--local', '--no-hardlinks', '--no-checkout', root, '.']);
    cmd('git', ['checkout', '--quiet', '--detach', base]);
    cmd('npm', ['ci', '--ignore-scripts', '--no-fund', '--no-audit']);
    cmd('git', ['apply', '--index', '--whitespace=error', '-'], patch);
    cmd('bwrap', [
      '--unshare-all',
      '--clearenv',
      '--new-session',
      '--die-with-parent',
      '--ro-bind',
      '/usr',
      '/usr',
      '--symlink',
      'usr/bin',
      '/bin',
      '--symlink',
      'usr/lib',
      '/lib',
      '--symlink',
      'usr/lib64',
      '/lib64',
      '--proc',
      '/proc',
      '--dev',
      '/dev',
      '--tmpfs',
      '/tmp',
      '--ro-bind',
      dir,
      '/src',
      '--tmpfs',
      '/src/.git',
      '--chdir',
      '/src',
      '--setenv',
      'PATH',
      '/usr/local/bin:/usr/bin:/bin',
      '--setenv',
      'HOME',
      '/tmp',
      '--setenv',
      'OPENSPEC_TELEMETRY',
      '0',
      '/bin/sh',
      '-ec',
      'node_modules/.bin/openspec validate --all --strict --no-interactive\n' +
        'npm run typecheck\nnode tests/ontology.ts\nnode tests/vault-compatibility.ts',
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
