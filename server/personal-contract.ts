import { z } from 'zod';
import { id, Problem } from './contracts.ts';
import type { Note } from './markdown.ts';
import { searchInput } from './retrieval.ts';

export const personalScope = {owner:'personal', collection:'personal'};
export const personalSearch = searchInput.extend({scope:searchInput.shape.scope.default('all')});
const body = z.string().min(1).max(24000).refine(s=>!!s.trim() && !s.includes('\0'));
const label = z.string().trim().min(1).max(200).refine(s=>!s.includes('\0'));
export const personalSave = z.strictObject({
  requestId:id,
  reason:label,
  hold:z.literal(false),
  expectedVersion:z.number().int().nonnegative(),
  edits:z.array(z.discriminatedUnion('op',[
    z.strictObject({op:z.literal('capture'), expectedVersion:z.literal(0), captureId:id,
      title:label, text:body, source:label.optional(), date:z.iso.date().optional()}),
    z.strictObject({op:z.literal('revise'), id:z.uuid(), expectedVersion:z.number().int().positive(),
      revision:z.string().regex(/^[a-f0-9]{40}$/), before:body, after:body,
      evidence:z.array(id).max(12).default([])}),
  ])).min(1).max(12),
});
export type PersonalSave = z.infer<typeof personalSave>;

// Run both at submission and inside the operator's write transaction.
export function validatePersonal(notes:Note[], save:PersonalSave) {
  if (save.expectedVersion!==save.edits[0].expectedVersion) throw new Problem('version_conflict');
  const targets = new Set<string>();
  for (const e of save.edits) {
    const target = e.op==='capture' ? e.captureId : e.id;
    if (targets.has(target)) throw new Problem('invalid_input');
    targets.add(target);
    if (e.op==='capture') {
      if (notes.some(n=>n.id===target || n.document.captureId===target)) throw new Problem('version_conflict');
      continue;
    }
    const note = notes.find(n=>n.id===e.id);
    if (!note || e.evidence.some(ref=>!notes.some(n=>n.id===ref))) throw new Problem('not_found');
    const body = note.document.raw.slice(note.document.bodyStart);
    const first = body.indexOf(e.before);
    if (e.expectedVersion!==note.version || e.revision!==note.revision ||
        first<0 || first!==body.lastIndexOf(e.before) || e.before===e.after)
      throw new Problem('version_conflict');
  }
}
