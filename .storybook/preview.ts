import type { Preview } from '@storybook/react-vite';
import '../src/theme.css';
import '../src/design-system.css';

const preview: Preview = {
  parameters: {
    layout: 'padded',
    options: { storySort: { order: ['Foundations', 'Components', 'Workspaces'] } },
  },
};
export default preview;
