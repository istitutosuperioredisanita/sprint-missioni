// @ts-check
const eslint = require('@eslint/js');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');

module.exports = tseslint.config(
  {
    ignores: ['src/main/webapp/vendor/**', 'src/main/webapp/swagger-ui/**', 'target/**', 'node_modules/**', 'e2e/**'],
  },
  {
    files: ['src/main/webapp/app/**/*.ts'],
    extends: [eslint.configs.recommended, ...tseslint.configs.recommended, ...tseslint.configs.stylistic, ...angular.configs.tsRecommended],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/directive-selector': ['error', { type: 'attribute', prefix: 'app', style: 'camelCase' }],
      '@angular-eslint/component-selector': ['error', { type: 'element', prefix: 'app', style: 'kebab-case' }],
      // parametri che le sottoclassi usano ridefinendo il metodo: il prefisso _ dice che qui non servono
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/main/webapp/app/**/*.html'],
    extends: [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility],
    rules: {
      // "!= null" controlla insieme null e undefined, nei template
      '@angular-eslint/template/eqeqeq': ['error', { allowNullOrUndefined: true }],
      // il campo utente del login riceve il fuoco all'apertura
      '@angular-eslint/template/no-autofocus': 'off',
    },
  },
);
