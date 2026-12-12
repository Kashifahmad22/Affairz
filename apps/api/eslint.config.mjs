import parser from '@typescript-eslint/parser';
export default [{ ignores: ['dist/**'] }, { files: ['src/**/*.ts'], languageOptions: { parser, parserOptions: { ecmaVersion: 'latest', sourceType: 'module' } }, rules: {} }];
