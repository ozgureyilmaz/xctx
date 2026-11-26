import tseslint from 'typescript-eslint';

export default [
  { ignores: ['dist/**', '.local/**', 'data/**'] },
  ...tseslint.configs.recommended,
];
