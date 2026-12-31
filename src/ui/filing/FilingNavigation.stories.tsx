import type { Meta, StoryObj } from '@storybook/react-vite';
import { FilingExample } from './FilingExample';
import './base.css';
import './core.css';

export default { title: 'Filing desk/Navigation', component: FilingExample } satisfies Meta<typeof FilingExample>;
export const Inbox: StoryObj<typeof FilingExample> = {};
