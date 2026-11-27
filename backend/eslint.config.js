const js = require('@eslint/js'), globals = require('globals');
module.exports = [js.configs.recommended, { files: ['**/*.js'], languageOptions: { sourceType: 'commonjs', globals: { ...globals.node, ...globals.jest } }, rules: { 'no-unused-vars': ['warn', { argsIgnorePattern: '^(next|req|res|_)', caughtErrors: 'none' }] } }, { ignores: ['node_modules/**', 'uploads/**'] }];
