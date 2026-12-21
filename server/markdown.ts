import { fromMarkdown } from 'mdast-util-from-markdown';
import type { RootContent } from 'mdast';
import { parseDocument } from 'yaml';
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
  raw: string;
  title: string;
  aliases: string[];
  captureId?: string;
  captureFingerprint?: string;
  source?: string;
  date?: string;
  scope: 'compiled' | 'sources' | 'inbox';
  passages: Passage[];
  links: Link[];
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
  const header = /^\uFEFF?---\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m.exec(raw);
  if (!header || header.index !== 0 || raw.includes('\0')) throw Error('Invalid note header');
  const yaml = parseDocument(header[1]);
  if (yaml.errors.length || yaml.warnings.length) throw Error('Invalid properties');
  const props = yaml.toJS({ maxAliasCount: 32 }) as Record<string, unknown>;
  if (!props || typeof props !== 'object' || Array.isArray(props)) throw Error('Missing properties');
  const title = property(props.title) ?? posix.basename(path, '.md');
  const aliases = [props.aliases ?? props.alias].flat().filter((s): s is string => typeof s === 'string');
  const bodyStart = header[0].length;
  const body = raw.slice(bodyStart);
  const passages: Passage[] = [],
    links: Link[] = [],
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
  function visit(node: RootContent) {
    const start = node.position!.start.offset!,
      end = node.position!.end.offset!;
    if (node.type === 'link' || node.type === 'image') {
      link(node.url, node.type === 'image', start);
    } else if (node.type === 'text') {
      const text = body.slice(start, end);
      for (const match of text.matchAll(/(!?)\[\[([^\]\n|]+)(?:\|([^\]\n]*))?\]\]/g))
        link(match[2], !!match[1], start + match.index, match[3]);
      for (const m of text.matchAll(/(?:^|\s)(\^[\w-]+)\s*$/gm)) anchors.push(m[1]);
    } else if ('children' in node) node.children.forEach(visit);
  }
  for (const node of fromMarkdown(body).children) {
    const start = node.position!.start.offset!,
      end = node.position!.end.offset!;
    visit(node);
    if (node.type === 'heading') {
      heading = body
        .slice(start, end)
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
    passages,
    anchors,
    scope: path.startsWith('sources/') ? 'sources' : path.startsWith('inbox/') ? 'inbox' : 'compiled',
    captureId: property(props['Capture ID']),
    captureFingerprint: property(props['Capture fingerprint']),
    source: property(props.source) ?? property(props.URL),
    date: property(props.date),
    conflicting: props.conflicting === true,
  };
}

// Resolve only inside the current collection. A bare basename must be unique.
export function resolveLinks(notes: Note[], files: Set<string>) {
  const keys = new Map<string, Set<Note>>();
  for (const note of notes) {
    const key = note.path.replace(/\.md$/i, '');
    for (const name of [key, posix.basename(key), ...note.document.aliases]) {
      if (!keys.has(name)) keys.set(name, new Set());
      keys.get(name)!.add(note);
    }
  }
  for (const note of notes)
    for (const link of note.document.links) {
      const relative = posix.join(posix.dirname(note.path), link.target);
      const key = link.target.replace(/\.md$/i, '');
      const qualified = link.target.includes('/') || link.target.endsWith('.md');
      const candidates = !link.target
        ? new Set([note])
        : ((qualified ? keys.get(relative.replace(/\.md$/i, '')) : undefined) ?? keys.get(key));
      const target = candidates?.size === 1 ? [...candidates][0] : undefined;
      if (target && (!link.anchor || target.document.anchors.includes(link.anchor))) {
        link.id = target.id;
        link.revision = target.revision;
      } else if (!candidates) {
        const asset = [relative, link.target].find((p) => files.has(p) && !p.endsWith('.md'));
        if (asset) link.asset = asset;
      }
    }
}
