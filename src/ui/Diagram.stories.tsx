import type { Meta, StoryObj } from '@storybook/react-vite';
import { DiagramExample } from '../notes/Diagram.tsx';
import '../knowledge.css';
export default { title: 'Components/Diagram', component: DiagramExample } satisfies Meta<
  typeof DiagramExample
>;
export const Decision: StoryObj<typeof DiagramExample> = {};
export const Hierarchy: StoryObj<typeof DiagramExample> = { args: { kind: 'Hierarchy' } };
export const Flow: StoryObj<typeof DiagramExample> = { args: { kind: 'Flow' } };
