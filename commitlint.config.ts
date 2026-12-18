import type { SyncRule, UserConfig } from '@commitlint/types';

const types = ['feat', 'fix', 'refactor', 'perf', 'style', 'docs', 'test', 'build', 'ci', 'chore'];

// Commitlint's built-in type-enum compares strings case-sensitively.
const allowedType: SyncRule = ({ type }) => [
  !type || types.includes(type.toLowerCase()),
  `type must be one of [${types.join(', ')}]`,
];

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
  parserPreset: {
    parserOpts: {
      headerPattern: /^([\p{L}][\p{L}\p{M}\p{N}_-]*)(?:\(([^()\s](?:[^()]*[^()\s])?)\))?!?: (\S.*)$/u,
      headerCorrespondence: ['type', 'scope', 'subject'],
      noteKeywords: ['BREAKING CHANGE', 'BREAKING-CHANGE'],
    },
  },
  plugins: [{ rules: { 'allowed-type': allowedType, 'breaking-footer': breakingFooter } }],
  rules: {
    'type-empty': [2, 'never'],
    'allowed-type': [2, 'always'],
    'subject-empty': [2, 'never'],
    'header-breaking-change': [2, 'never'],
    'body-leading-blank': [2, 'always'],
    'footer-leading-blank': [2, 'always'],
    'breaking-footer': [2, 'always'],
  },
} satisfies UserConfig;
