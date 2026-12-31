import { fromMarkdown } from 'mdast-util-from-markdown';
import { decodeDiagram, mermaid, type DiagramData } from './codec.ts';

// Only work on validated notes. Match the publisher's body boundary without parsing YAML in the browser.
export function body(raw: string) {
  const opener = /^\uFEFF?---[ \t]*(?:\r\n|\r|\n|$)/.exec(raw);
  if (!opener) return raw;
  const rest = raw.slice(opener[0].length);
  const end = /(?:^|(?<=[\r\n]))---[ \t]*(?:\r\n|\r|\n|$)/.exec(rest);
  if (!end) throw Error('Cannot identify the note body.');
  return rest.slice(end.index + end[0].length);
}

export type Change = { before: string; after: string };
export function unique(text: string, span: string) {
  return text.includes(span) && text.indexOf(span) === text.lastIndexOf(span);
}

export function restoration(raw: string, previous: string): Change | null {
  const before = body(raw),
    after = body(previous);
  if (!before.trim() || !after.trim() || before === after || Math.max(before.length, after.length) > 24000)
    return null;
  // Leave room for the request ID, two versions, revision, restore reason and one evidence ID.
  // Those fields use at most 1 KiB with the bounded IDs and fixed restore reason.
  if (new TextEncoder().encode(JSON.stringify({ before, after })).length > 32768 - 1024) return null;
  // A former body must never turn into a YAML header on a headerless note.
  if (raw === before && /^\uFEFF?---[ \t]*(?:\r\n|\r|\n|$)/.test(after)) return null;
  return { before, after };
}

export function replace(raw: string, { before, after }: Change) {
  const text = body(raw);
  if (!unique(text, before)) throw Error('Select a unique diagram before saving.');
  return raw.slice(0, raw.length - text.length) + text.replace(before, () => after);
}
export function diagramChange(before: string, data: DiagramData): Change {
  const serialized = mermaid(data);
  const original = blocks(before)[0]?.attrs;
  if (
    original?.source === before &&
    original.data.kind === data.kind &&
    original.data.labels.length === data.labels.length
  ) {
    // Keep the original fences, indentation, trailing spaces and individual line endings.
    const changed = new Map<string, string>();
    for (const match of serialized.matchAll(/^[^\S\r\n]*N(\d+)[^"\r\n]*"([^"\r\n]*)"/gm)) {
      const id = match[1]!;
      const index = Number(id);
      if (original.data.labels[index] !== data.labels[index]) changed.set(id, match[2]!);
    }
    const expected = data.labels.filter((label, index) => label !== original.data.labels[index]).length;
    if (changed.size === expected) {
      const after = before.replace(
        /^([^\S\r\n]*N(\d+)[^"\r\n]*")([^"\r\n]*)"/gm,
        (declaration: string, prefix: string, id: string) => {
          const payload = changed.get(id);
          if (payload === undefined) return declaration;
          changed.delete(id);
          return `${prefix}${payload}"`;
        },
      );
      if (!changed.size) {
        // Retained whitespace can push a longer label past the decoder's size limit.
        const candidate = blocks(after)[0]?.attrs;
        if (
          candidate?.source === after &&
          candidate.data.kind === data.kind &&
          candidate.data.labels.length === data.labels.length &&
          candidate.data.labels.every((label, index) => label === data.labels[index])
        ) {
          return { before, after };
        }
      }
    }
  }
  return { before, after: serialized.replaceAll('\n', before.match(/\r\n?|\n/)?.[0] ?? '\n') };
}

// No HTML, link, embed or script renderer. Keep source offsets instead of reserializing the document.
export function blocks(raw: string) {
  const text = body(raw);
  const bom = Number(text.startsWith('\uFEFF'));
  return fromMarkdown(text).children.map((node) => {
    const { start, end } = node.position!;
    const source = text.slice(bom + start.offset!, bom + end.offset!);
    if (
      node.type === 'code' &&
      node.lang === 'mermaid' &&
      !node.meta &&
      /^```mermaid[ \t]*[\r\n]/.test(source) &&
      /[\r\n]```[ \t]*$/.test(source)
    ) {
      const data = decodeDiagram(node.value);
      if (data) return { type: 'diagram', attrs: { data, source, unique: unique(text, source) } };
    }
    const heading = node.type === 'heading';
    const value = heading ? source.replace(/^#{1,6}\s+/, '') : source;
    return {
      type: heading ? 'heading' : node.type === 'code' ? 'source' : 'paragraph',
      content: value ? [{ type: 'text', text: value }] : [],
    };
  });
}
