import type { Meta, StoryObj } from '@storybook/react-vite';
import { action } from 'storybook/actions';
import { Goals, type GoalsData } from './Goals';
import '../goals.css';

const report = {
  id: 'demo-report',
  label: 'Reported progress',
  type: 'Observation' as const,
  scope: 'personal',
  effective: '2026-01-05',
  recorded: '2026-01-05',
  period: '2025',
  source: 'Studio review',
  value: 78000,
  metric: 'ownership-income',
  subject: 'income',
  client: 'assistant',
};
const goal = {
  id: 'income',
  label: 'Replace employment income',
  parents: [],
  version: 5,
  source: 'Studio',
  metricId: report.metric,
  unit: 'USD',
  latest: report,
  recent: [report],
  issue: null,
  milestones: [
    {
      type: 'Milestone' as const,
      goal: 'income',
      metric: 'gross',
      label: 'minimum',
      id: 'minimum',
      value: 90000,
      confirmed: true,
      effective: '2025-01-01',
      recorded: '2025-01-01',
      source: 'Owner',
      scope: 'personal',
      gap: 12000,
      surplus: 0,
    },
  ],
};
const data: GoalsData = { goals: [goal], pending: [], history: [] };
export default {
  title: 'Workspaces/Goals',
  component: Goals,
  parameters: { layout: 'fullscreen' },
  args: {
    signedIn: true,
    busy: false,
    login: () => {},
    save: action('Save'),
    navigate: action('Navigate'),
    reload: action('Reload'),
    logout: action('Sign out'),
  },
} satisfies Meta<typeof Goals>;
type Story = StoryObj<typeof Goals>;
export const SignIn: Story = { args: { signedIn: false } };
export const Loading: Story = { args: { busy: true } };
export const Empty: Story = { args: { data: { goals: [], pending: [], history: [] } } };
export const Unavailable: Story = { args: { error: 'Workspace unavailable. Reload to try again.' } };
export const Saved: Story = { args: { data, message: 'Saved. Workspace refreshed.' } };
export const Pending: Story = {
  args: {
    data: {
      ...data,
      pending: [
        {
          action: 'propose_change',
          status: 'pending',
          proposalId: 'proposal',
          requestId: 'sample',
          expectedVersion: 5,
          version: 5,
          recordedAt: '2026-01-06T10:00:00Z',
          client: 'assistant',
          actor: 'studio',
          goalId: 'income',
          evidenceIds: [],
          change: {
            action: 'set_milestone',
            goalId: 'income',
            metricId: report.metric,
            unit: 'USD',
            tier: 'minimum',
            value: 95000,
          },
          reason: 'Allow for seasonal demand.',
        },
      ],
    },
  },
};

export const Conflict: Story = {
  args: {
    ...Pending.args,
    failedProposal: {
      id: 'proposal',
      message: 'This record changed. Reload and check the latest version before deciding.',
    },
  },
};
