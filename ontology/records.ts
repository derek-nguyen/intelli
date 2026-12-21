// The synthetic review's attributes. Link targets and cardinality are validated
// against relationships.yaml before the fixture is used.
interface Fields {
  Area: Record<never, never>;
  AreaInitiative: { area: string; initiative: string };
  Goal: { parents?: string[]; reportMetric?: string; verifiedMetric?: string };
  Initiative: { goals: string[]; implements?: string };
  Commitment: { initiative: string; state: string; due?: string; completed?: string; suggested?: string };
  Metric: { unit: string; rule: string };
  Milestone: {
    goal: string; metric: string; value: number; confirmed: boolean;
    window?: string; deadline?: string | null; rationale?: string;
  };
  Observation: {
    metric: string; subject: string; value?: number; year?: number; currency?: string;
    period?: string; client?: string; coverage?: string; validThrough?: string; verifiedZero?: boolean;
  };
  IncomeEvent: {
    category: string; amount: number | null; payment: string | null;
    recipient: string; currency: string; actual: boolean; payer?: string;
  };
  Organization: Record<never, never>;
  Opportunity: { goals: string[]; status: string; evidenceLevel: string };
  Criterion: { minimum: number; confirmed: boolean; strategies: string[]; authority?: string; rationale?: string };
  Scenario: {
    opportunity: string; goal: string; organization?: string; strategy: string;
    criteria: string[]; skills: string[]; horizonMonths: number; currency: string;
    scopeOfEstimate: string; buyers?: number; capital: number; testCost?: number;
    hoursPerWeek: number; coverage: string; ownerIncome: number | null;
    revenue?: number; netProfit?: number; cashAfterDebt?: number;
    accounts?: { control: string; annual: number | null }[];
    missing: string[]; next: string; stage?: string;
  };
  Skill: { demonstration: string };
  Role: { organization: string; skills: string[]; status: string; requirement: string };
  LearningActivity: { skills: string[]; state: string };
  WorkSample: { initiative: string; skills: string[]; activity: string; outcomes: string[]; assessment: string };
  Evidence: {
    organization?: string; scenario?: string; opportunity?: string; kind: string;
    claim: string; relation: string; relevance?: string; verified?: boolean; version?: string;
  };
  Decision: {
    goals: string[]; alternatives: string[]; chosen?: string; criteria: string[]; milestone: string;
    evidence?: string[]; outcomes?: string[]; expectedHours?: number; rationale: string; review?: string;
  };
  Outcome: { decision: string; observations: string[]; limitation: string };
}

export type Kind = keyof Fields;
export type Attributes<K extends Kind> = Fields[K] & { recorded?: string; scope?: string; supersedes?: string };
export type Row<K extends Kind = Kind> = {
  [T in K]: Attributes<T> & {
    type: T; id: string; label: string; effective: string; recorded: string; source: string; scope: string;
  };
}[K];
