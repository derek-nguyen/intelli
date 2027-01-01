import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { impact } from './release-impact.ts';

export type Release = { version: string; revision: string; date: string };
export function parseVersion(value: string) {
  if (!/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(value)) throw Error('Expected stable MAJOR.MINOR.PATCH');
  return value.split('.').map(BigInt);
}
export function bump(value: string, part: string) {
  const [major, minor, patch] = parseVersion(value);
  if (part === 'major') return [major + 1n, 0, 0].join('.');
  if (part === 'minor') return [major, minor + 1n, 0].join('.');
  if (part === 'patch') return [major, minor, patch + 1n].join('.');
  throw Error('Choose major, minor or patch');
}

export function validate(entries: Release[], log: string) {
  if (!Array.isArray(entries) || !entries.length) throw Error('Missing release history');
  const headings = log.replaceAll('\r\n', '\n').split(/^## /m).slice(1);
  if (headings.shift()?.split('\n')[0] !== '[Unreleased]' || headings.length !== entries.length)
    throw Error('Expected Unreleased followed by every release');
  const revisions = new Set<string>();
  return entries.map(({ version, revision, date }, i) => {
    if (typeof version !== 'string' || typeof revision !== 'string' || typeof date !== 'string')
      throw Error('Invalid release fields');
    parseVersion(version);
    if (!/^[0-9a-f]{40}$/.test(revision) || revisions.has(revision)) throw Error('Expected a unique full release revision');
    revisions.add(revision);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(date).toISOString().slice(0, 10) !== date)
      throw Error('Invalid release date');
    const previous = entries[i + 1];
    if (previous && (previous.date > date || !['major', 'minor', 'patch'].some(p => bump(previous.version, p) === version)))
      throw Error('Expected one SemVer bump, newest first');
    const [title, ...body] = headings[i].split('\n');
    const notes = body.join('\n').trim();
    if (title !== '[' + version + '] - ' + date || !/^- \S/m.test(notes)) throw Error('Missing matching changelog notes');
    return { version, revision, date, tag: 'v' + version, notes };
  });
}

function git(...args: string[]) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }).replace(/\n$/, '');
}
function main() {
  const [cmd = 'check', arg, to] = process.argv.slice(2);
  const releases = validate(JSON.parse(readFileSync('releases.json', 'utf8')), readFileSync('CHANGELOG.md', 'utf8'));
  const latest = releases[0];
  switch (cmd) {
    case 'check':
      for (const release of releases) {
        git('merge-base', '--is-ancestor', release.revision, 'HEAD');
        const ref = 'refs/tags/' + release.tag;
        if (git('tag', '--list', release.tag) && git('rev-parse', ref + '^{commit}') !== release.revision)
          throw Error('Release tag points to a different commit: ' + release.tag);
      }
      console.log('Validated', releases.length, 'release(s). Latest entry', latest.tag, latest.revision);
      break;
    case 'next': console.log(bump(latest.version, arg)); break;
    case 'notes': {
      const release = releases.find(r => r.tag === (arg ?? latest.tag));
      if (!release) throw Error('Unknown release');
      console.log(release.notes + '\n\nSource revision `' + release.revision + '`');
      break;
    }
    case 'impact':
      console.log(JSON.stringify(impact(git, arg ?? latest.revision, to ?? git('rev-parse', 'HEAD')), null, 2));
      break;
    default: throw Error('Expected check, next, notes or impact');
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
