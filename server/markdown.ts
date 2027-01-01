import { fromMarkdown } from 'mdast-util-from-markdown';
import type { RootContent } from 'mdast';
import { isMap, parseDocument } from 'yaml';
import { posix } from 'node:path';
import { digest } from './embedding.ts';

export interface Passage {
  heading: string;
  start: number;
  end: number;
  text: string;
  fingerprint: string;
}
export interface Link {
  target: string;
  anchor?: string;
  alias?: string;
  embed: boolean;
  start: number;
  id?: string;
  revision?: string;
  asset?: string;
}
export interface Document {
  blob?: string;
  library?: {key:string; downloadId:string};
  raw: string;
  title: string;
  aliases: string[];
  noteType?: string;
  captureId?: string;
  captureFingerprint?: string;
  source?: string;
  date?: string;
  scope: 'compiled' | 'sources' | 'inbox';
  passages: Passage[];
  links: Link[];
  wikiStarts?: number[];
  anchors: string[];
  conflicting: boolean;
  bodyStart: number;
}
export interface Note {
  id: string;
  path: string;
  revision: string;
  version: number;
  recorded: string;
  document: Document;
}

function property(x: unknown) {
  return typeof x === 'string' && x.trim() ? x : undefined;
}
export function markdown(path: string, raw: string): Document {
  if (raw.includes('\0')) throw Error('Invalid note header');
  // Only the first line can declare YAML. Never retry a broken opener at a later block.
  const opener = /^\uFEFF?---[ \t]*(?:\r\n|\r|\n|$)/.exec(raw);
  let bodyStart = 0;
  let props: Record<string, unknown> = {};
  if (opener) {
    const rest = raw.slice(opener[0].length);
    const closer = /(?:^|(?<=[\r\n]))---[ \t]*(?:\r\n|\r|\n|$)/.exec(rest);
    if (!closer) throw Error('Invalid note header');
    // Parse lone CR as a line break without changing any offsets in the original note.
    const header = rest.slice(0, closer.index).replace(/\r(?!\n)/g, '\n');
    const yaml = parseDocument(header);
    if (yaml.errors.length || yaml.warnings.length) throw Error('Invalid properties');
    // Tagged scalars can become JS objects, and YAML sets share the mapping node type.
    const root = yaml.contents;
    if (!isMap(root) || (root.tag && root.tag !== 'tag:yaml.org,2002:map'))
      throw Error('Missing properties');
    props = yaml.toJS({ maxAliasCount: 32 });
    bodyStart = opener[0].length + closer.index + closer[0].length;
  }
  const title = property(props.title) ?? posix.basename(path, '.md');
  const aliases = [props.aliases ?? props.alias].flat().filter((s): s is string => typeof s === 'string');
  const body = raw.slice(bodyStart);
  // Markdown ignores an initial BOM. Keep it in the body and translate positions back to raw text.
  const bom = body.startsWith('\uFEFF') ? 1 : 0;
  const passages: Passage[] = [],
    links: Link[] = [],
    wikiStarts: number[] = [],
    anchors: string[] = [];
  let heading = title;
  function link(value: string, embed: boolean, start: number, alias?: string) {
    const [target, ...fragment] = value.split('#');
    if (/^[a-z][\w+.-]*:/i.test(target)) return;
    let decoded = target;
    try {
      decoded = decodeURIComponent(target);
    } catch {
      /* unresolved literal */
    }
    links.push({
      target: decoded,
      anchor: fragment.join('#') || undefined,
      alias,
      embed,
      start: start + bodyStart,
    });
  }
  const tree = fromMarkdown(body);
  const definitions = new Map<string, string>();
  // References can precede their definitions. The first definition wins.
  function indexDefinitions(node: RootContent) {
    if (node.type === 'definition') {
      if (!definitions.has(node.identifier)) definitions.set(node.identifier, node.url);
    } else if ('children' in node) node.children.forEach(indexDefinitions);
  }
  tree.children.forEach(indexDefinitions);
  // Link labels may contain formatted images, but their text is not a separate backlink.
  function visitLabelImages(node: RootContent) {
    if (node.type === 'image' || node.type === 'imageReference') visit(node);
    else if ('children' in node) node.children.forEach(visitLabelImages);
  }
  function visit(node: RootContent) {
    const start = bom + node.position!.start.offset!,
      end = bom + node.position!.end.offset!;
    if (node.type === 'link' || node.type === 'image') {
      link(node.url, node.type === 'image', start);
      if (node.type === 'link') node.children.forEach(visitLabelImages);
    } else if (node.type === 'linkReference' || node.type === 'imageReference') {
      const url = definitions.get(node.identifier);
      if (url !== undefined) link(url, node.type === 'imageReference', start);
      if (node.type === 'linkReference') node.children.forEach(visitLabelImages);
    } else if (node.type === 'text') {
      const text = body.slice(start, end);
      for (const match of text.matchAll(/(!?)\[\[([^\]\n|]+)(?:\|([^\]\n]*))?\]\]/g)) {
        wikiStarts.push(bodyStart + start + match.index);
        link(match[2], !!match[1], start + match.index, match[3]);
      }
      for (const m of text.matchAll(/(?:^|\s)(\^[\w-]+)\s*$/gm)) anchors.push(m[1]);
    } else if ('children' in node) node.children.forEach(visit);
  }
  for (const node of tree.children) {
    const start = bom + node.position!.start.offset!,
      end = bom + node.position!.end.offset!;
    visit(node);
    if (node.type === 'heading') {
      const source = body.slice(start, end);
      const atx = /^#{1,6}(?:[ \t]|$)/.test(source);
      heading = (atx ? source.replace(/[ \t]#+[ \t]*$/, '') : source)
        .replace(/^#+\s*/, '')
        .split('\n')[0]
        .trim();
      anchors.push(heading);
      continue;
    }
    for (let from = start; from < end;) {
      let to = Math.min(end, from + 1200);
      if (to < end && /[\uD800-\uDBFF]/.test(body[to - 1])) to--;
      const text = body.slice(from, to);
      passages.push({
        heading,
        start: bodyStart + from,
        end: bodyStart + to,
        text,
        fingerprint: digest(text),
      });
      from = to;
    }
  }
  if (!passages.length)
    passages.push({ heading, start: bodyStart, end: bodyStart, text: '', fingerprint: digest(title) });
  return {
    raw,
    title,
    aliases,
    bodyStart,
    links,
    wikiStarts,
    passages,
    anchors,
    scope: path.startsWith('sources/') ? 'sources' : path.startsWith('inbox/') ? 'inbox' : 'compiled',
    noteType: property(props.type),
    captureId: property(props['Capture ID']),
    captureFingerprint: property(props['Capture fingerprint']),
    source: property(props.source) ?? property(props.URL),
    date: property(props.date),
    conflicting: props.conflicting === true,
  };
}

// A promotion can retain the inbox evidence alongside a separately authored source.
// Keep the original as the idempotency target, regardless of Git or database order.
export function captureRecords<T extends Pick<Note, 'path' | 'document'>>(notes: T[]) {
  const records = new Map<string, { original: T; source?: T }>();
  for (const note of notes) {
    const { captureId } = note.document;
    if (!captureId) continue;
    const prior = records.get(captureId);
    if (!prior) {
      records.set(captureId, { original: note });
      continue;
    }
    const [original, source] =
      note.document.scope === 'inbox' ? [note, prior.original] : [prior.original, note];
    // Revisions indexed before provenance support still contain the exact YAML.
    const type = (n: T) => n.document.noteType ?? markdown(n.path, n.document.raw).noteType;
    if (
      prior.source ||
      original.document.scope !== 'inbox' ||
      type(original) !== 'capture' ||
      source.document.scope !== 'sources' ||
      type(source) !== 'source' ||
      !original.document.captureFingerprint ||
      original.document.captureFingerprint !== source.document.captureFingerprint
    )
      throw Error('Duplicate capture identity');
    records.set(captureId, { original, source });
  }
  return records;
}

function matchesAnchor(anchors: string[], anchor: string | undefined, wiki: boolean): boolean {
  if (!anchor || anchors.includes(anchor)) return true;
  if (wiki || !anchor.includes('%')) return false;
  try {
    return anchors.includes(decodeURIComponent(anchor));
  } catch {
    // Malformed fragments can only match their original literal text.
    return false;
  }
}

// Prefer exact vault paths for wikilinks and relative paths for qualified Markdown links.
// Basename and alias fallbacks must be unique.
export function resolveLinks(notes: Note[], files: Set<string>) {
  const paths = new Map<string, Note>();
  const keys = new Map<string, Set<Note>>();
  for (const note of notes) {
    const key = note.path.replace(/\.md$/i, '');
    paths.set(key, note);
    for (const name of [key, posix.basename(key), ...note.document.aliases]) {
      if (!keys.has(name)) keys.set(name, new Set());
      keys.get(name)!.add(note);
    }
  }
  for (const note of notes) {
    if (!note.document.links.length) continue;
    // Older stored revisions lack the parser's distinction between [[A]] and [[A]](B.md).
    const wiki = new Set(note.document.wikiStarts ?? markdown(note.path, note.document.raw).wikiStarts);
    for (const link of note.document.links) {
      const relative = posix.join(posix.dirname(note.path), link.target);
      const key = link.target.replace(/\.md$/i, '');
      const qualified = link.target.includes('/') || link.target.endsWith('.md');
      const relativeKey = qualified ? relative.replace(/\.md$/i, '') : undefined;
      const candidates = !link.target
        ? new Set([note])
        : ((relativeKey !== undefined ? keys.get(relativeKey) : undefined) ?? keys.get(key));
      const isWiki = wiki.has(link.start);
      const exactKey = isWiki ? key : relativeKey;
      const exact = link.target && exactKey !== undefined ? paths.get(exactKey) : undefined;
      const target = exact ?? (candidates?.size === 1 ? [...candidates][0] : undefined);
      if (target && matchesAnchor(target.document.anchors, link.anchor, isWiki)) {
        link.id = target.id;
        link.revision = target.revision;
      } else if (!candidates) {
        const asset = [relative, link.target].find((p) => files.has(p) && !p.endsWith('.md'));
        if (asset) link.asset = asset;
      }
    }
  }
}
