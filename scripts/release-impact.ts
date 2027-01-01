// Deployed as a reviewed operator copy. Never import executable code from a moving checkout.
type Git = (...args: string[]) => string;
const oid = /^[0-9a-f]{40}$/;

// Runtime and unfamiliar inputs default to deployment review. CI scope is a separate decision.
export function operational(path: string): boolean {
  return /^(?:\.agents|\.github|\.husky|\.storybook|doc|openspec|tests)\//.test(path) ||
    /^(?:[A-Z][A-Z0-9_-]*\.md|\.gitignore|commitlint\.config\.ts|test_[^/]+\.py|releases\.json)$/.test(path) ||
    /^(?:deploy|ontology)\/(?:[^/]+\/)*[^/]+\.md$/.test(path) ||
    /^src\/ui\/.+\.stories\.tsx$/.test(path) ||
    /^scripts\/(?:benchmark-scan|ci-scope|factory-(?:regression|scorecard)|post-release-cleanup|recall-(?:fixture|run|score)|release(?:-impact)?|retrieval-ci|vault-compatibility|visual)\.ts$/.test(path) ||
    /^scripts\/(?:check_release\.py|parallel-checks\.sh)$/.test(path);
}

function countFiles(git: Git, base: string, head: string) {
  const raw = git('diff', '--no-ext-diff', '--no-textconv', '--no-renames', '--raw', '-z', base, head, '--');
  const fields = raw.split('\0');
  if (fields.pop() !== '' || fields.length % 2) throw Error('Incomplete release diff');
  let deployable = 0, operationalOnly = 0;
  for (let i = 0; i < fields.length; i += 2) {
    const regular = /^:(?:000000|100644|100755) (?:000000|100644|100755) [a-f0-9]+ [a-f0-9]+ [AMD]$/.test(fields[i]);
    if (regular && operational(fields[i + 1])) operationalOnly++;
    else deployable++;
  }
  return { deployable, operational: operationalOnly };
}

export function impact(git: Git, base: string, head: string) {
  if (!oid.test(base) || !oid.test(head)) throw Error('Expected full revisions');
  git('merge-base', '--is-ancestor', base, head);
  const files = countFiles(git, base, head);
  // The net tree decides whether a release is useful, even when individual merges were reverted.
  const kind = base === head ? 'CURRENT' : files.deployable ? 'DEPLOYABLE' : 'OPERATIONAL_ONLY';
  const log = git('log', '--first-parent', '--format=%H%x09%s', base + '..' + head, '--');
  const lines = log ? log.split('\n') : [];
  // Bound work per check. An unusually long backlog still gets a complete net diff.
  const changes = lines.length > 64 ? null : lines.map(line => {
    const sha = line.slice(0, 40);
    if (!oid.test(sha)) throw Error('Invalid history');
    const pr = /(?:^Merge pull request #|\(#)(\d+)(?:\)$| from )/.exec(line.slice(41));
    const counts = countFiles(git, sha + '^1', sha);
    return { sha, pr: pr ? Number(pr[1]) : null, kind: counts.deployable ? 'deployable' : 'operational' };
  });
  const deployable = changes?.filter(c => c.kind === 'deployable').length ?? null;
  return { kind, total: lines.length, deployable, operational: deployable === null ? null : lines.length - deployable, files, changes };
}

// ls-remote lists a tag object and its peeled commit separately for annotated tags.
export function versionTag(refs: string, commit: string | null) {
  if (!commit || !oid.test(commit)) return null;
  const tags = new Map<string, string>();
  for (const row of refs.split('\n')) {
    const match = /^([a-f0-9]{40})\trefs\/tags\/(v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))(\^\{\})?$/.exec(row);
    if (match && (match[3] || !tags.has(match[2]))) tags.set(match[2], match[1]);
  }
  const matches = [...tags].filter(([, sha]) => sha === commit);
  return matches.length === 1 ? matches[0][0] : null;
}
