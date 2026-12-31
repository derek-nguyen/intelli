import type { Meta, StoryObj } from '@storybook/react-vite';
import { AgendaGroup, samples } from './Today';

const now = new Date(2026, 0, 5, 9);
const { calendar, priorities } = samples(now);
const empty = { refreshed: now, items: [] };
const yesterday = new Date(2026, 0, 4, 22);

export default { title: 'Components/Agenda', component: AgendaGroup } satisfies Meta<typeof AgendaGroup>;
type Story = StoryObj<typeof AgendaGroup>;

export const Schedule: Story = { args: { now, kind: 'calendar', source: calendar } };
export const Priorities: Story = { args: { now, kind: 'priorities', source: priorities } };
export const EmptySchedule: Story = { args: { now, kind: 'calendar', source: empty } };
export const EmptyPriorities: Story = { args: { now, kind: 'priorities', source: empty } };
export const Outdated: Story = { args: { now, kind: 'calendar', source: { ...calendar, refreshed: yesterday } } };
export const Unavailable: Story = { args: { now, kind: 'calendar', source: null } };
export const Malformed: Story = {
  args: { now, kind: 'calendar', source: { refreshed: now, items: [
    // @ts-expect-error Exercise unreadable input at the source boundary.
    null,
  ] } },
};
