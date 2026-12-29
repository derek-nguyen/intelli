import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const docs = /^(?:README\.md|ROADMAP\.md|doc\/[\w./-]+\.md|openspec\/(?:changes|specs)\/[\w./-]+(?:\.md|\/\.openspec\.yaml))$/;

// Read both sides of renames as separate changes. Symlinks, submodules,
// executable modes and unfamiliar event shapes always take the full path.
export function docsOnly(raw: string): boolean {
  const fields = raw.split('\0');
  if (fields.pop() !== '' || !fields.length || fields.length % 2) return false;
  for (let i = 0; i < fields.length; i += 2) {
    if (!/^:(?:000000|100644) (?:000000|100644) [a-f0-9]+ [a-f0-9]+ [AMD]$/.test(fields[i]) ||
        !docs.test(fields[i+1]) || /[\r\n]/.test(fields[i+1])) return false;
  }
  return true;
}

export function scope(event: string, ref: string, before: string, git: (...args: string[]) => string) {
  try {
    if (!['pull_request', 'push', 'merge_group'].includes(event)) return;
    // A push of one docs commit on a code branch still needs visual artifacts.
    const base = event === 'push' && ref !== 'refs/heads/main'
      ? git('merge-base', 'origin/main', 'HEAD').trim() : before;
    if (!/^[a-f0-9]{40}$/.test(base) || /^0+$/.test(base)) return;
    git('merge-base', '--is-ancestor', base, 'HEAD');
    const qualifies = (sha: string) => docsOnly(git('diff', '--no-renames', '--raw', '-z', sha, 'HEAD'));
    if (!qualifies(base)) return;
    if (event === 'push' && ref !== 'refs/heads/main' && before !== base && !/^0{40}$/.test(before)) {
      // Reverting runtime changes can leave a docs-only cumulative diff.
      if (!/^[a-f0-9]{40}$/.test(before)) return;
      git('merge-base', '--is-ancestor', before, 'HEAD');
      if (!qualifies(before)) return;
    }
    return base;
  } catch {
    // A missing base or oversized diff must never skip verification.
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = scope(process.env.GITHUB_EVENT_NAME!, process.env.GITHUB_REF!, process.env.CI_BASE!,
    (...args) => execFileSync('git', args, {encoding:'utf8'}));
  if (base) execFileSync('git', ['diff','--check',base,'HEAD'], {stdio:'inherit'});
  const lane = base ? 'docs' : 'full';
  console.log('Verification lane', lane);
  appendFileSync(process.env.GITHUB_OUTPUT!, 'lane=' + lane + '\n');
}
