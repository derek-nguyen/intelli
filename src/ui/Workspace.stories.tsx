import type { Meta, StoryObj } from '@storybook/react-vite';
import { action } from 'storybook/actions';
import { DecisionReview, type ReviewSnapshot } from './review/Review';
import { samples, Today } from './today/Today';

declare const __STUDIO_REVIEWS__: ReviewSnapshot[];

const now = new Date(2026, 0, 5, 9);
const briefing = samples(now);
const states = ['current', 'empty', 'outdated', 'unavailable'] as const;
type State = typeof states[number];

function source<T>(sample: { refreshed: Date; items: T[] }, state: State) {
  switch (state) {
    case 'current': return sample;
    case 'empty': return { refreshed: now, items: [] };
    case 'outdated': return { ...sample, refreshed: new Date(2026, 0, 4, 22) };
    case 'unavailable': return null;
  }
}

export default {
  title: 'Workspaces',
  parameters: { layout: 'fullscreen' },
  // Standalone app files live outside the story catalog.
  decorators: [Story => (
    <div onClick={event => {
      const link = event.target instanceof Element && event.target.closest('nav a[href]');
      if (!link) return;
      event.preventDefault();
      action('Open workspace')(link.getAttribute('href'));
    }}>
      <Story/>
    </div>
  )],
} satisfies Meta;

type Controls = { calendar: State; priorities: State };
export const DailyBriefing: StoryObj<Controls> = {
  args: { calendar: 'current', priorities: 'current' },
  argTypes: {
    calendar: { control: 'select', options: states },
    priorities: { control: 'select', options: states },
  },
  render: ({ calendar, priorities }) => <Today now={now} briefing={{
    calendar: source(briefing.calendar, calendar),
    priorities: source(briefing.priorities, priorities),
  }}/>,
};
export const PrioritiesUnavailable: StoryObj<Controls> = {
  ...DailyBriefing, args: { calendar: 'current', priorities: 'unavailable' },
};
export const CalendarUnavailable: StoryObj<Controls> = {
  ...DailyBriefing, args: { calendar: 'unavailable', priorities: 'current' },
};
export const EmptyCalendarAndOutdatedTasks: StoryObj<Controls> = {
  ...DailyBriefing, name: 'Outdated tasks', args: { calendar: 'empty', priorities: 'outdated' },
};
export const StudioReview: StoryObj = {
  render: () => <DecisionReview reviews={__STUDIO_REVIEWS__}/>,
};

const noon = new Date(2026, 0, 5, 12);
export const AfterInterview: StoryObj = {
  render: () => <Today now={noon} briefing={samples(noon)}/>,
};
