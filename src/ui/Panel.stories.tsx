import type { Meta, StoryObj } from '@storybook/react-vite';
import { Panel } from './Workspace';

const meta = { title: 'Components/Decision panel', component: Panel } satisfies Meta<typeof Panel>;
export default meta;

export const Evidence: StoryObj<typeof meta> = {
  args: {
    title: 'Pause the service',
    children: <>
      <p>Delivery took seven hours. Test a smaller scope before accepting another project.</p>
      <details>
        <summary>What changed?</summary>
        <p>The first project took three hours longer than the four-hour estimate.</p>
      </details>
    </>,
  },
};
