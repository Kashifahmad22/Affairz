import parser from '@typescript-eslint/parser';
export default [{ ignores: ['dist/**'] }, { files: ['src/**/*.{ts,tsx}'], languageOptions: { parser, parserOptions: { ecmaVersion: 'latest', sourceType: 'module', ecmaFeatures: { jsx: true } } }, rules: {} }];
