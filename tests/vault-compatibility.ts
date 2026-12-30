import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { markdown, resolveLinks } from '../server/markdown.ts';
import { exportVault, gitBytes, tree } from '../server/vault.ts';
import { fixture } from './vault.ts';

// A vault path can also be the basename of several other notes.
{
  const note = (path: string, body: string) => ({
    path, id: path, revision: 'snapshot', version: 1, recorded: '',
    document: markdown(path, '---\ntitle: Example\n---\n' + body),
  });
  const source = note('area/Home.md', [
    '[[Index|All topics]] ![[Index#Overview]] [[Index#Local]]',
    '[Local](Index.md) [[Local]](Index.md) [[area/Index]] [[Pilot]] [[Missing]]',
  ].join('\n'));
  const legacy = note('old/Home.md', '[[Index]] [[Pilot]]');
  delete legacy.document.wikiStarts;
  const notes = [
    source, legacy, note('area/Index.md', '# Local'), note('Index.md', '# Overview'),
    note('area/Pilot.md', 'First'), note('other/Pilot.md', 'Second'),
  ];
  resolveLinks(notes, new Set(notes.map((n) => n.path)));
  assert.deepEqual(legacy.document.links.map((link) => link.id), ['Index.md', undefined]);
  assert.deepEqual(source.document.links.map((link) => link.id), [
    'Index.md', 'Index.md', undefined, 'area/Index.md', 'area/Index.md', 'area/Index.md',
    undefined, undefined,
  ]);

  // Decode Markdown fragments once without rewriting the source or wikilinks.
  const references = [
    '[Timing](Pilot.md#Lead%20Time)',
    '[Coffee](Pilot.md#Caf%C3%A9)',
    '[Missing](Pilot.md#Missing%20Heading)',
    '[Malformed](Pilot.md#Caf%C3%ZZ)',
    '[Double](Pilot.md#Lead%2520Time)',
    '[[Pilot#Lead%20Time]]',
    '[[Pilot#Lead Time]]',
    '[Literal](Pilot.md#Rate%20Limit)',
    '[Literal malformed](Pilot.md#Rate%ZZ)',
  ];
  const body = ['# References 🚢', '', ...references].join('\r\n');
  const raw = '---\ntitle: Example\n---\n' + body;
  const linked = note('area/References.md', body);
  const pilotBody = [
    '## Lead Time ##', '', 'Allow two weeks for delivery.', '',
    '## C#', '', 'Language notes.', '',
    '# Café', '', '# Rate%20Limit', '', '# Rate%ZZ',
  ].join('\r\n');
  const pilotRaw = '---\ntitle: Example\n---\n' + pilotBody;
  const pilot = note('area/Pilot.md', pilotBody);
  assert.deepEqual(pilot.document.anchors, ['Lead Time', 'C#', 'Café', 'Rate%20Limit', 'Rate%ZZ']);
  assert.deepEqual(pilot.document.passages.map(({ text, heading }) => [text, heading]), [
    ['Allow two weeks for delivery.', 'Lead Time'],
    ['Language notes.', 'C#'],
  ]);
  assert.deepEqual(markdown('Headings.md', '## Schedule\t###  \n\nLiteral ##\n---').anchors, [
    'Schedule', 'Literal ##',
  ]);
  pilot.id = 'synthetic-pilot';
  pilot.revision = 'pilot-revision';
  const offsets = references.map((reference) => raw.indexOf(reference));
  const anchors = [
    'Lead%20Time', 'Caf%C3%A9', 'Missing%20Heading', 'Caf%C3%ZZ', 'Lead%2520Time',
    'Lead%20Time', 'Lead Time', 'Rate%20Limit', 'Rate%ZZ',
  ];
  const assertSourcePreserved = () => {
    assert.deepEqual(Buffer.from(pilot.document.raw), Buffer.from(pilotRaw));
    assert.deepEqual(Buffer.from(linked.document.raw), Buffer.from(raw));
    assert.deepEqual(linked.document.links.map((link) => link.start), offsets);
    assert.deepEqual(linked.document.links.map((link) => link.anchor), anchors);
  };
  assertSourcePreserved();
  assert.doesNotThrow(() => resolveLinks([linked, pilot], new Set([linked.path, pilot.path])));
  const resolved = [pilot.id, pilot.revision];
  const unresolved = [undefined, undefined];
  assert.deepEqual(linked.document.links.map((link) => [link.id, link.revision]), [
    resolved, resolved, unresolved, unresolved, unresolved, unresolved, resolved, resolved, resolved,
  ]);
  assertSourcePreserved();

  // Forward references use their original positions, not the definition positions.
  const uses = ['[Evidence][pilot]', '![Chart][chart]', '[Missing][missing]'];
  const referenceBody = [
    '# Evidence 🚢', '', ...uses, '',
    '[pilot]: Pilot.md#Schedule',
    '[chart]: assets/chart.png',
    '[missing]: Missing.md',
    '[PILOT]: Wrong.md',
    '[unused]: Unused.md',
  ].join('\r\n');
  const referenceRaw = '---\ntitle: Example\n---\n' + referenceBody;
  const home = note('Home.md', referenceBody);
  const destination = note('Pilot.md', '# Schedule');
  destination.id = 'synthetic-reference-pilot';
  destination.revision = 'reference-pilot-revision';
  const referenceOffsets = uses.map((use) => referenceRaw.indexOf(use));
  const assertReferencesPreserved = () => {
    assert.deepEqual(Buffer.from(home.document.raw), Buffer.from(referenceRaw));
    assert.equal(home.document.links.length, 3);
    assert.deepEqual(home.document.links.map((link) => link.start), referenceOffsets);
    assert.deepEqual(home.document.links.map((link) => [link.target, link.anchor, link.embed]), [
      ['Pilot.md', 'Schedule', false],
      ['assets/chart.png', undefined, true],
      ['Missing.md', undefined, false],
    ]);
  };
  assertReferencesPreserved();
  resolveLinks([home, destination], new Set([home.path, destination.path, 'assets/chart.png']));
  assert.deepEqual(home.document.links.map((link) => [link.id, link.revision, link.asset]), [
    [destination.id, destination.revision, undefined],
    [undefined, undefined, 'assets/chart.png'],
    [undefined, undefined, undefined],
  ]);
  assertReferencesPreserved();

  // A linked image contributes both the outer citation and the nested attachment.
  const inlineImage = '![Chart](assets/chart.png)';
  const referenceImage = '![Chart][chart]';
  for (const [citation, image] of [
    [`[${inlineImage}][pilot]`, inlineImage],
    [`[${referenceImage}][pilot]`, referenceImage],
    [`[${referenceImage}](Pilot.md#Schedule)`, referenceImage],
    [`[${inlineImage}](Pilot.md#Schedule)`, inlineImage],
    [`[See [[Label]] **${referenceImage}**](Pilot.md#Schedule)`, referenceImage],
    [`[See [[Label]] **${referenceImage}**][pilot]`, referenceImage],
  ] as const) {
    const nestedBody = [
      '# Evidence 🚢', '', citation, '',
      '[pilot]: Pilot.md#Schedule',
      '[chart]: assets/chart.png',
    ].join('\r\n');
    const nestedRaw = '---\ntitle: Example\n---\n' + nestedBody;
    const nested = note('Home.md', nestedBody);
    const assertNestedPreserved = () => {
      assert.deepEqual(Buffer.from(nested.document.raw), Buffer.from(nestedRaw));
      assert.deepEqual(nested.document.wikiStarts, []);
      assert.deepEqual(nested.document.links.map((link) => [
        link.target, link.anchor, link.embed, link.start,
      ]), [
        ['Pilot.md', 'Schedule', false, nestedRaw.indexOf(citation)],
        ['assets/chart.png', undefined, true, nestedRaw.indexOf(image)],
      ]);
    };
    assertNestedPreserved();
    resolveLinks([nested, destination], new Set([nested.path, destination.path, 'assets/chart.png']));
    assert.deepEqual(nested.document.links.map((link) => [link.id, link.revision, link.asset]), [
      [destination.id, destination.revision, undefined],
      [undefined, undefined, 'assets/chart.png'],
    ]);
    assertNestedPreserved();
  }
}

const vault = fixture();
const { root, repo, work, first, head, put, git, commit } = vault;

function run(directory: string, revision: string, failure?: RegExp) {
  const result = spawnSync(process.execPath, ['scripts/vault-compatibility.ts', directory, revision], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  assert.ifError(result.error);
  assert.equal(result.status, failure ? 1 : 0);
  const { stdout: output, stderr: error } = result;
  assert.ok(!(output + error).includes(root));
  assert.doesNotMatch(output + error, /PRIVATE|PILOT-42|Dispatch|six weeks|fatal:|Command failed/);
  if (failure) {
    assert.equal(output, '');
    assert.match(error, failure);
  } else assert.equal(error, '');
  return output;
}

try {
  const original = run(repo, first);
  const baseline = {
    counts: {
      notes: 7, promotedPairs: 0, attachmentsOrSidecars: 2, savedViews: 1, duplicateBasenames: 1,
      unresolvedOrAmbiguousLinks: 1, brokenEmbeds: 0, missingAttachments: 0,
    },
    duplicateBasenames: [['wiki/a/Pilot.md', 'wiki/b/Pilot.md']],
    unresolvedOrAmbiguousLinks: [{ path: 'wiki/Other.md', start: 21 }],
    brokenEmbeds: [],
    missingAttachments: [],
  };
  assert.deepEqual(JSON.parse(original), baseline);
  assert.equal(run(repo, head), original);
  const invalidRepository = /^Expected a complete local repository root without replacement refs\.\n$/;
  git('replace', head, first);
  try {
    run(work, head, invalidRepository);
  } finally {
    git('replace', '-d', head);
  }
  assert.equal(run(work, head), original);
  // Hide each loose object independently while its tree entry remains intact.
  const unreadable = /^Unreadable vault blob or unsupported Markdown note\.\n$/;
  for (const file of ['assets/logo.svg', 'assets/data.csv', 'Pilots.base', 'wiki/Checklist.md']) {
    const oid = git('rev-parse', first + ':' + file);
    const object = join(work, '.git', 'objects', oid.slice(0, 2), oid.slice(2));
    const hidden = join(root, 'hidden-object');
    renameSync(object, hidden);
    try {
      run(work, first, unreadable);
    } finally {
      renameSync(hidden, object);
    }
  }
  // Build synthetic snapshots directly so the fixture's checkout remains intact.
  const note = git('rev-parse', first + ':wiki/Checklist.md');
  git('tag', '-a', 'tagged-note', '-m', 'PRIVATE', note);
  const tagged = git('rev-parse', 'refs/tags/tagged-note');
  const unsafe = /^Unsafe or unsupported vault entry, or unreadable tree\.\n$/;
  function withSnapshot(objects: string[], entries: string[], check: (revision: string) => void) {
    const input = Buffer.concat(objects.flatMap((oid, index) => [
      Buffer.from((entries[index] ?? '100644 PRIVATE.md') + '\0'), Buffer.from(oid, 'hex'),
    ]));
    const raw = join(root, 'synthetic-tree');
    writeFileSync(raw, input);
    const treeId = git('hash-object', '--literally', '-w', '-t', 'tree', raw);
    const revision = git('commit-tree', treeId, '-p', head, '-m', 'test: synthetic snapshot');
    git('update-ref', 'refs/heads/main', revision, head);
    try {
      check(revision);
    } finally {
      git('update-ref', 'refs/heads/main', head, revision);
    }
  }
  function malformed(objects: string[], expected: RegExp, entries: string[] = []) {
    withSnapshot(objects, entries, (revision) => run(work, revision, expected));
  }

  // The shared reader and exporter must reject duplicate paths without a preflight check.
  const workingVault = { owner: 'synthetic', collection: 'example', repo: work };
  const otherNote = git('rev-parse', first + ':wiki/Other.md');
  assert.notEqual(note, otherNote);
  const duplicateEntries = ['100644 Example.md', '100644 Example.md'];
  const unsafeEntry = /^Unsafe or unsupported vault entry$/;
  for (const second of [otherNote, note]) {
    withSnapshot([note, second], duplicateEntries, (revision) => {
      const destination = join(root, 'duplicate-export');
      assert.throws(() => tree(work, revision), { message: unsafeEntry });
      assert.throws(() => exportVault(workingVault, revision, destination), { message: unsafeEntry });
      assert.equal(existsSync(destination), false);
    });
  }

  // Identical blobs at distinct paths must both survive export unchanged.
  const paths = ['Example.md', 'Other.md'];
  const source = gitBytes(work, 'cat-file', 'blob', note);
  withSnapshot([note, note], paths.map((path) => '100644 ' + path), (revision) => {
    const destination = join(root, 'shared-blob-export');
    assert.equal(exportVault(workingVault, revision, destination), 2);
    for (const path of paths) {
      assert.deepEqual(readFileSync(join(destination, path)), source);
    }
  });

  malformed([tagged], unreadable);
  malformed([note, note], unsafe);
  const empty = join(root, 'empty');
  writeFileSync(empty, '');
  const emptyTree = git('hash-object', '-w', '-t', 'tree', empty);
  malformed([emptyTree], unsafe, ['40000 .git']);
  malformed([emptyTree], unsafe, ['40000 empty']);
  malformed([note, note], unsafe, ['100644 a', '100644 a/b.md']);
  malformed([note, git('rev-parse', head + ':wiki')], unsafe, ['100644 a', '40000 a']);

  git('add', 'scratch.txt');
  put('wiki/Checklist.md', 'PRIVATE dirty edit');
  put('draft.md', 'PRIVATE untracked');
  const state = () => [
    git('show-ref'), git('status', '--porcelain'), git('diff'), git('diff', '--cached'),
    readFileSync(join(work, 'draft.md'), 'utf8'),
  ];
  const before = state();
  assert.equal(run(work, first), original);
  assert.equal(run(work, first), original);
  assert.deepEqual(state(), before);

  git('reset', '--quiet', 'HEAD', '--', 'scratch.txt');
  git('restore', 'wiki/Checklist.md');
  const path = 'wiki/Extra.md';
  const body = [
    '---', 'title: PRIVATE', 'aliases: [PRIVATE.v2]', '---', '[[Turnaround]] ![[wiki/a/Pilot#Schedule]]',
    '[data](../assets/data.csv) ![logo](../assets/logo.svg) `[[PRIVATE]]`',
    '[[PRIVATE note]] [[PRIVATE.v2#PRIVATE]] ![[PRIVATE embed]]',
    '![image](../assets/PRIVATE.png) [file](PRIVATE.pdf)',
  ].join('\n');
  put(path, body);
  git('add', path);
  git('commit', '-qm', 'docs: add synthetic references');
  const revision = git('rev-parse', 'HEAD');
  const at = (marker: string) => ({ path, start: body.indexOf(marker) });
  const updated = run(work, revision);
  assert.deepEqual(JSON.parse(updated), {
    counts: {
      ...baseline.counts, notes: 8, unresolvedOrAmbiguousLinks: 4, brokenEmbeds: 2, missingAttachments: 2,
    },
    duplicateBasenames: baseline.duplicateBasenames,
    unresolvedOrAmbiguousLinks: [
      at('[[PRIVATE note]]'), at('[[PRIVATE.v2#PRIVATE]]'), at('[file]'),
      ...baseline.unresolvedOrAmbiguousLinks,
    ],
    brokenEmbeds: [at('![[PRIVATE embed]]'), at('![image]')],
    missingAttachments: [at('![image]'), at('[file]')],
  });
  assert.equal(run(work, first), original);
  put('assets/PRIVATE.png', 'PRIVATE');
  assert.equal(run(work, revision), updated);

  put('draft.md', body);
  const capture = (type: string, fingerprint = 'PRIVATE', id = 'example') =>
    ['---', 'type: ' + type, 'Capture ID: ' + id, 'Capture fingerprint: ' + fingerprint,
      '---', 'PRIVATE'].join('\n');
  put('inbox/Original.md', capture('capture'));
  put('sources/Derived.md', capture('source'));
  const pair = commit('test: promoted capture');
  assert.equal(JSON.parse(run(work, pair)).counts.promotedPairs, 1);
  for (const value of [capture('source', 'different'), capture('source', ''), capture('capture')]) {
    put('sources/Derived.md', value);
    run(work, commit('test: reject conflicting provenance'), unreadable);
  }
  put('sources/Derived.md', capture('source'));
  put('sources/Third.md', capture('source'));
  run(work, commit('test: reject a third claimant'), unreadable);
  git('rm', '-q', 'inbox/Original.md', 'sources/Derived.md', 'sources/Third.md');
  git('commit', '-qm', 'test: remove promotion examples');

  put('inbox/First.md', capture('capture', 'shared', 'first'));
  put('sources/Second.md', capture('source', 'shared', 'second'));
  const separate = commit('test: distinct captures with matching fingerprints');
  const separateReport = run(work, separate);
  assert.equal(JSON.parse(separateReport).counts.promotedPairs, 0);
  put('sources/First.md', capture('source', 'shared', 'first'));
  put('inbox/Second.md', capture('capture', 'shared', 'second'));
  const paired = commit('test: pair distinct captures');
  assert.equal(JSON.parse(run(work, paired)).counts.promotedPairs, 2);
  assert.equal(run(work, separate), separateReport);
  git('rm', '-q', 'inbox/First.md', 'inbox/Second.md', 'sources/First.md', 'sources/Second.md');
  git('commit', '-qm', 'test: remove distinct capture examples');

  git('tag', '-a', 'synthetic', '-m', 'PRIVATE');
  git('switch', '-qc', 'other');
  git('commit', '--allow-empty', '-qm', 'docs: outside main');
  for (const invalid of [
    'main', '--help', first.slice(0, 8), '0'.repeat(40), git('rev-parse', 'HEAD'),
    git('rev-parse', 'synthetic'), git('rev-parse', 'HEAD:wiki/Extra.md'),
  ]) run(work, invalid, /^Expected a full commit on the ancestry of main\.\n$/);
  git('switch', '-q', 'main');
  const plain = 'PRIVATE plain text';
  put('draft.md', plain);
  const plainRevision = commit('test: accept plain Markdown');
  const plainReport = JSON.parse(run(work, plainRevision));
  assert.equal(plainReport.counts.notes, baseline.counts.notes + 2);
  assert.equal(markdown('draft.md', plain).bodyStart, 0);
  const legacy = [
    '\uFEFF# PRIVATE heading 🚢', '', '[[wiki/Checklist]] and [[PRIVATE missing]]', '',
    '---', 'title: PRIVATE body', 'type: generated-housekeeping', '---', '',
  ].join('\r\n');
  put('draft.md', legacy);
  const legacyRevision = commit('test: snapshot headerless Markdown with original offsets');
  const legacyReport = JSON.parse(run(work, legacyRevision));
  assert.deepEqual(legacyReport, {
    ...plainReport,
    counts: {
      ...plainReport.counts,
      unresolvedOrAmbiguousLinks: plainReport.counts.unresolvedOrAmbiguousLinks + 1,
    },
    unresolvedOrAmbiguousLinks: [
      { path: 'draft.md', start: legacy.indexOf('[[PRIVATE missing]]') },
      ...plainReport.unresolvedOrAmbiguousLinks,
    ],
  });
  assert.equal(run(work, plainRevision), JSON.stringify(plainReport, null, 2) + '\n');
  const crHeader = '\uFEFF--- \t\rtitle: PRIVATE\raliases: [Synthetic beacon]\r---\r';
  const crRaw = crHeader + 'PRIVATE body\r\r[[wiki/Checklist]]';
  put('draft.md', crRaw);
  const crRevision = commit('test: accept declared YAML with lone CR line endings');
  assert.deepEqual(JSON.parse(run(work, crRevision)), plainReport);
  const crDocument = markdown('draft.md', crRaw);
  assert.equal(crDocument.raw, crRaw);
  assert.equal(crDocument.bodyStart, crHeader.length);
  assert.equal(crDocument.title, 'PRIVATE');
  assert.deepEqual(crDocument.aliases, ['Synthetic beacon']);
  assert.equal(crDocument.links[0].start, crRaw.indexOf('[[wiki/Checklist]]'));
  for (const invalid of [
    '---', '\uFEFF--- \t', '---\n', '---\n---\nPRIVATE', '---\n# PRIVATE\n---\n',
    '---\ntitle: PRIVATE', '---\ntitle: [PRIVATE\n---\n', '---\n- PRIVATE\n---\n',
    '---\n!!timestamp 2025-01-01\n---\nPRIVATE', '---\n!!binary SGVsbG8=\n---\nPRIVATE',
    '---\n!!set {PRIVATE: null}\n---\nPRIVATE', '---\n!!omap [title: PRIVATE]\n---\nPRIVATE',
    '\uFEFF--- \t\r\ntitle: [PRIVATE\r\n---\r\ntitle: Valid\r\n---\r\n',
    '---\r', '---\r---\rPRIVATE', '---\rtitle: PRIVATE', '---\rtitle: [PRIVATE\r---\r',
    '\uFEFF--- \t\rtitle: [PRIVATE\r---\rtitle: Valid\r---\r',
    'PRIVATE\0body', '---\ntitle: Valid\n---\nPRIVATE\0body',
  ]) {
    put('draft.md', invalid);
    run(work, commit('test: reject invalid Markdown declaration or NUL'), unreadable);
  }
  writeFileSync(join(work, 'draft.md'), Buffer.concat([Buffer.from('PRIVATE'), Buffer.from([0xc3, 0x28])]));
  run(work, commit('test: reject malformed UTF-8'), unreadable);
  put('draft.md', body);
  symlinkSync(join(root, 'PRIVATE'), join(work, 'redirect'));
  run(work, commit('test: symlink'), unsafe);
  git('rm', '-q', 'redirect');
  put('run.sh', '#!/bin/sh\ntouch PRIVATE-executed\n');
  chmodSync(join(work, 'run.sh'), 0o755);
  run(work, commit('test: executable'), unsafe);
  assert.equal(git('status', '--porcelain'), '');
  git('rm', '-q', 'run.sh');
  // A regular file mode can disguise a commit object in ls-tree output.
  git('update-index', '--add', '--cacheinfo', '100644', first, 'wrong.base');
  git('commit', '-qm', 'test: saved view points to a commit');
  run(work, git('rev-parse', 'HEAD'), unreadable);
  git('rm', '--cached', '-q', 'wrong.base');
  git('update-index', '--add', '--cacheinfo', '160000', first, 'module');
  git('commit', '-qm', 'test: gitlink');
  run(work, git('rev-parse', 'HEAD'), unsafe);
  // The local bare remote still has the missing object. Even a filter alone
  // must fail before Git can hydrate the checkout from it.
  const logo = git('rev-parse', first + ':assets/logo.svg');
  const loose = join(work, '.git', 'objects', logo.slice(0, 2), logo.slice(2));
  const hidden = join(root, 'missing-logo');
  renameSync(loose, hidden);
  git('config', 'remote.origin.partialCloneFilter', 'blob:none');
  try {
    run(work, first, invalidRepository);
  } finally {
    git('config', '--unset', 'remote.origin.partialCloneFilter');
  }
  assert.throws(() => git('cat-file', '-e', logo));
  renameSync(hidden, loose);
  git('config', 'remote.origin.promisor', 'true');
  run(work, first, invalidRepository);
  console.log('Vault compatibility checks passed.');
} finally {
  vault.close();
}
