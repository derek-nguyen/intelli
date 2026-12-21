import type { Meta, StoryObj } from '@storybook/react-vite';
import { action } from 'storybook/actions';
import { Areas, type AreaData, type AreaFilter } from './Areas';
import '../goals.css';

const day = '2026-01-05';
const filter: AreaFilter = { day, period: 'today', area: '' };
const project = { id: 'studio', label: 'Test a forecasting studio', areaIds: ['business'] };
const data: AreaData = {
  areas: [
    { id: 'business', label: 'Business' },
    { id: 'finance', label: 'Finance' },
  ],
  projects: [project],
  work: [
    {
      id: 'interview',
      label: 'Interview a buyer',
      initiative: 'studio',
      areaIds: project.areaIds,
      due: day,
      dueStatus: 'today',
    },
  ],
  pending: [],
};
const pending: AreaData = {
  ...data,
  pending: [
    {
      client: 'Studio assistant',
      proposalId: 'sample',
      version: 0,
      reason: 'Track revenue work in both areas.',
      evidenceIds: ['filing'],
      change: { action: 'link_area', initiativeId: 'studio', areaId: 'finance' },
    },
  ],
};

export default {
  title: 'Workspaces/Areas',
  component: Areas,
  parameters: { layout: 'fullscreen' },
  args: {
    signedIn: true,
    busy: false,
    currentDay: day,
    filter,
    login: () => {},
    save: action('Save'),
    browse: action('Browse'),
    navigate: action('Navigate'),
    reload: action('Reload'),
    logout: action('Sign out'),
  },
} satisfies Meta<typeof Areas>;
type Story = StoryObj<typeof Areas>;
export const SignIn: Story = { args: { signedIn: false } };
export const Loading: Story = { args: { busy: true } };
export const Empty: Story = { args: { data: { areas: [], work: [], projects: [], pending: [] } } };
export const Unassigned: Story = {
  args: {
    data: { areas: [], projects: [{ ...project, areaIds: [] }], work: [], pending: [] },
    filter: { ...filter, area: '*' },
  },
};
export const Unavailable: Story = {
  args: { error: 'Workspace unavailable. Reload to check what was saved.' },
};
export const Pending: Story = { args: { data: pending } };
export const Conflict: Story = {
  args: { data: pending, error: 'This record changed. Reload and check the latest version before deciding.' },
};
export const Saved: Story = { args: { data, message: 'Saved. Workspace refreshed.' } };
export const Week: Story = {
  args: {
    data: {
      ...data,
      work: [
        { ...data.work[0], id: 'outline', label: 'Outline a pilot', due: '2026-01-02', dueStatus: 'overdue' },
        ...data.work,
        { ...data.work[0], id: 'brief', label: 'Send the brief', due: '2026-01-09', dueStatus: 'upcoming' },
      ],
    },
    filter: { ...filter, period: 'week' },
  },
};
