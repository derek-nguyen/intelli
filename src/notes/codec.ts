export const presets = {
  Flow: ['Draft', 'Review', 'Publish'],
  Decision: ['Ready to share?', 'Publish', 'Revise'],
  Hierarchy: ['Project', 'Design', 'Engineering', 'QA'],
};
export type Kind = keyof typeof presets;
export type DiagramData = { kind: Kind; labels: string[] };

export function valid(d: unknown): d is DiagramData {
  const data = d as DiagramData;
  return (
    !!data &&
    Object.hasOwn(presets, data.kind) &&
    Array.isArray(data.labels) &&
    data.labels.length >= 2 &&
    data.labels.length <= (data.kind === 'Flow' ? 6 : 4) &&
    (data.kind !== 'Decision' || data.labels.length === 3) &&
    data.labels.every(
      (s) => typeof s === 'string' && s.trim().length > 0 && s.length <= 60 && !/[\u0000-\u001f]/.test(s)
    )
  );
}

// Mermaid accepts decimal entity codes inside quoted labels. Keep markup and delimiters inert.
export function mermaid({ kind, labels }: DiagramData) {
  const safe = labels.map((s) => s.replace(/["&#<>`\\%]/g, (c) => '#' + c.charCodeAt(0) + ';'));
  const nodes = safe.map(
    (s, i) => '  N' + i + (kind === 'Decision' && i === 0 ? '{"' + s + '"}' : '["' + s + '"]')
  );
  const edges = labels
    .slice(1)
    .map(
      (_, i) =>
        '  N' +
        (kind === 'Flow' ? i : 0) +
        ' -->' +
        (kind === 'Decision' ? (i ? '|No|' : '|Yes|') : '') +
        ' N' +
        (i + 1)
    );
  return ['```mermaid', kind === 'Flow' ? 'flowchart LR' : 'flowchart TD', ...nodes, ...edges, '```'].join(
    '\n'
  );
}

// Interpret only the small, reversible authoring format. No diagram script engine runs.
export function decodeDiagram(source: string): DiagramData | null {
  if (source.length > 4096) return null;
  const lines = source
    .replace(/\r\n?/g, '\n')
    .trim()
    .split('\n')
    .map((line) => line.trim());
  const labels: string[] = [];
  for (const line of lines.slice(1)) {
    const match = /^N[0-5](?:\["([^"]*)"\]|\{"([^"]*)"\})$/.exec(line);
    if (!match) break;
    labels.push(
      (match[1] ?? match[2]).replace(/#(34|38|35|60|62|96|92|37);/g, (_, code) =>
        String.fromCharCode(Number(code))
      )
    );
  }
  const kind = lines[0] === 'flowchart LR' ? 'Flow' : lines[1]?.startsWith('N0{') ? 'Decision' : 'Hierarchy';
  const data: DiagramData = { kind, labels };
  if (!valid(data)) return null;
  const canonical = mermaid(data)
    .split('\n')
    .slice(1, -1)
    .map((line) => line.trim());
  return canonical.join('\n') === lines.join('\n') ? data : null;
}
