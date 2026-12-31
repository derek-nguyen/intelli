import library from '../library.css?inline';
import knowledge from '../knowledge.css?inline';
import type { Meta, StoryObj } from '@storybook/react-vite';
import guide from '../../doc/design/system.html?raw';
import css from '../design-system.css?inline';
import goals from '../goals.css?inline';

const document = guide.replace('<link rel="stylesheet" href="../../src/design-system.css">', () => '<style>' + css + '</style>')
  .replace('<link rel="stylesheet" href="../../src/library.css">', () => '<style>' + library + '</style>')
  .replace('<link rel="stylesheet" href="../../src/knowledge.css">', () => '<style>' + knowledge + '</style>')
  .replace('<link rel="stylesheet" href="../../src/goals.css">', () => '<style>' + goals + '</style>');

export default { title: 'Foundations', parameters: { layout: 'fullscreen' } } satisfies Meta;

export const DesignGuide: StoryObj = {
  render: () => <iframe title="Intelli design system" srcDoc={document}
    style={{ display: 'block', width: '100%', height: '100vh', border: 0 }}/>,
};
