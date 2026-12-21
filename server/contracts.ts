import { z } from 'zod';

export const id = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const label = z.string().trim().min(1).max(200);
const unit = z.string().trim().min(1).max(24);
const day = z.iso.date();
const period = z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/);
const amount = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const version = z.number().int().nonnegative();
export const tier = z.enum(['minimum', 'target', 'aspiration']);
const target = { goalId: id, metricId: id, unit, value: amount };
export const create = z.strictObject({ label, unit, parents: z.array(id).max(10).optional() });
export const milestone = z.strictObject({
  ...target,
  tier,
  window: label.optional(),
  deadline: day.optional(),
});
export const progress = z.strictObject({ ...target, period, observedOn: day, source: label });
export const change = z.discriminatedUnion('action', [
  create.extend({ action: z.literal('create_goal') }),
  milestone.extend({ action: z.literal('set_milestone') }),
  progress.extend({ action: z.literal('record_progress') }),
]);
const envelope = { requestId: id, expectedVersion: version };
const proposal = z.strictObject({
  ...envelope,
  change,
  reason: label,
  evidenceIds: z.array(id).max(12).optional(),
});
const verdict = z.strictObject({ ...envelope, proposalId: id, reason: label });
export const actions = {
  create_goal: create.extend(envelope),
  set_milestone: milestone.extend(envelope),
  record_progress: progress.extend(envelope),
  propose_change: proposal,
  approve_change: verdict,
  reject_change: verdict,
};
export type Action = keyof typeof actions;
export type Change = z.infer<typeof change>;
export type Command = { [A in Action]: { action: A } & z.infer<(typeof actions)[A]> }[Action];
export const receipt = z.object({
  status: z.enum(['recorded', 'pending', 'approved', 'rejected']),
  requestId: id,
  goalId: id.optional(),
  observationId: id.optional(),
  proposalId: id.optional(),
  version,
  recordedAt: z.string(),
});
export type Receipt = z.infer<typeof receipt>;
export type Event = Receipt & {
  actor: string;
  client: string;
  action: Action;
  grant?: string;
  change: Change;
  previous?: { id: string; value: number };
  expectedVersion: number;
  reason?: string;
  evidenceIds: string[];
};
const page = {
  day: day.optional(),
  limit: z.number().int().min(1).max(100).optional(),
  cursor: z.string().max(140).optional(),
};
export const queries = {
  goals: z.strictObject({ ...page, goalId: id.optional(), period: period.optional() }),
  today: z.strictObject(page),
  evidence: z.strictObject({ ...page, id: id.optional() }),
  decisions: z.strictObject({ ...page, goalId: id.optional() }),
  opportunities: z.strictObject({ ...page, goalId: id.optional(), opportunityId: id.optional() }),
  income: z.strictObject({
    ...page,
    goalId: id.optional(),
    year: z.number().int().min(1900).max(9999).optional(),
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .optional(),
  }),
};
export type View = keyof typeof queries;
export const codes = {
  invalid_input: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  version_conflict: 409,
  too_large: 413,
  unavailable: 503,
};
export class Problem extends Error {
  code: keyof typeof codes;
  constructor(code: keyof typeof codes) {
    super(code);
    this.code = code;
  }
}
export function parse<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) throw new Problem('invalid_input');
  return result.data;
}
export const permission = z.strictObject({ id, expiresAt: z.iso.datetime() });
export const grant = z.strictObject({
  id,
  goalId: id,
  metricId: id,
  unit,
  period,
  expiresAt: z.iso.datetime(),
});
export const access = z
  .strictObject({
    owner: id,
    clients: z
      .array(
        z.strictObject({
          id,
          token: z.string().regex(/^[\w.-]{32,256}$/),
          knowledge: id.optional(),
          reviewer: z.boolean().optional(),
          deal: z.boolean().optional(),
          propose: z.boolean().optional(),
          proposal: permission.optional(),
          report: grant.optional(),
        })
      )
      .min(1),
  })
  .refine(
    ({ clients }) =>
      clients.filter((c) => c.reviewer).length === 1 &&
      new Set(clients.map((c) => c.token)).size === clients.length &&
      new Set(clients.map((c) => c.id)).size === clients.length
  );
export type Access = z.infer<typeof access>;
export type Client = Access['clients'][number];
export type Principal = { owner: string; client: Client };
export const today = () => new Date().toISOString().slice(0, 10);
export function canReport(client: Client) {
  return !!client.report && Date.parse(client.report.expiresAt) > Date.now();
}

export function canPropose(client: Client) {
  return client.proposal ? Date.parse(client.proposal.expiresAt) > Date.now() : client.propose === true;
}
