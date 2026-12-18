import type { SyncRule, UserConfig } from '@commitlint/types';

const breakingFooter: SyncRule = ({ footer }) => {
  const lines = footer?.split('\n') ?? [];
  const valid = lines.every(line =>
    !/^breaking[ -]change:/i.test(line) || /^BREAKING[ -]CHANGE: \S/.test(line)
  );
  return [valid, 'Use BREAKING CHANGE: <description> or BREAKING-CHANGE: <description>'];
};

export default {
  helpUrl: 'https://www.conventionalcommits.org/en/v1.0.0/',
  defaultIgnores: false,
  // The specification allows custom types and does not prescribe capitalization or line length.
  parserPreset: {
    parserOpts: {
      headerPattern: /^([\p{L}][\p{L}\p{M}\p{N}_-]*)(?:\(([^()\s](?:[^()]*[^()\s])?)\))?!?: (\S.*)$/u,
      headerCorrespondence: ['type', 'scope', 'subject'],
      noteKeywords: ['BREAKING CHANGE', 'BREAKING-CHANGE'],
    },
  },
  plugins: [{ rules: { 'breaking-footer': breakingFooter } }],
  rules: {
    'type-empty': [2, 'never'],
    'subject-empty': [2, 'never'],
    'header-breaking-change': [2, 'never'],
    'body-leading-blank': [2, 'always'],
    'footer-leading-blank': [2, 'always'],
    'breaking-footer': [2, 'always'],
  },
} satisfies UserConfig;
