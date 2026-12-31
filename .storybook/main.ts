import type { StorybookConfig } from '@storybook/react-vite';
import { execFileSync } from 'node:child_process';

const config: StorybookConfig = {
  stories: ['../src/ui/**/*.stories.tsx'],
  framework: '@storybook/react-vite',
  core: { disableTelemetry: true },
  typescript: { reactDocgen: false },
  viteFinal(config) {
    config.define = {
      ...config.define,
      __STUDIO_REVIEWS__: execFileSync(process.execPath, ['scripts/reviews.ts'], { encoding: 'utf8' }).trim(),
    };
    return config;
  },
};
export default config;
