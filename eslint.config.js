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
      // tipi espliciti: per i dati di forma variabile usare unknown e restringere
      '@typescript-eslint/no-explicit-any': 'error',
      // jQuery e Bootstrap 3 servono solo allo script del menu SSO del CNR (bundle sso-cnr, core/auth/menu-sso-cnr.ts):
      // l'applicazione usa Angular Material e non deve tornare a dipendere da loro
      'no-restricted-imports': ['error', {
        paths: [
          { name: 'jquery', message: 'jQuery serve solo al menu SSO del CNR: usare Angular/Material.' },
          { name: 'bootstrap', message: 'Bootstrap 3 serve solo al menu SSO del CNR: usare Angular Material.' },
        ],
        patterns: [{ group: ['bootstrap/*'], message: 'Bootstrap 3 serve solo al menu SSO del CNR: usare Angular Material.' }],
      }],
      'no-restricted-globals': ['error',
        { name: '$', message: 'jQuery serve solo al menu SSO del CNR: usare Angular/Material.' },
        { name: 'jQuery', message: 'jQuery serve solo al menu SSO del CNR: usare Angular/Material.' },
      ],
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
      // niente $any(): i tipi dei template sono controllati come nel codice
      '@angular-eslint/template/no-any': 'error',
    },
  },
);
