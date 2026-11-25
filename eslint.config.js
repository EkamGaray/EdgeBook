// ESLint setup recommended by Expo: https://docs.expo.dev/guides/using-eslint/
// eslint-plugin-prettier reports formatting differences as lint errors, and
// its recommended config turns off ESLint rules that would clash with Prettier.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const eslintPluginPrettierRecommended = require('eslint-plugin-prettier/recommended');

module.exports = defineConfig([
  expoConfig,
  eslintPluginPrettierRecommended,
  {
    ignores: ['dist/*', 'web-build/*', '.expo/*'],
  },
]);
