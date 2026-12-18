import type { Meta, StoryObj } from '@storybook/react-vite';
import guide from '../../doc/design/system.html?raw';
import css from '../design-system.css?inline';

const document = guide.replace('<link rel="stylesheet" href="../../src/design-system.css">', () => '<style>' + css + '</style>');

export default { title: 'Foundations', parameters: { layout: 'fullscreen' } } satisfies Meta;

export const DesignGuide: StoryObj = {
  render: () => <iframe title="Intelli design system" srcDoc={document}
    style={{ display: 'block', width: '100%', height: '100vh', border: 0 }}/>,
};
