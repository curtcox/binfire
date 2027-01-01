// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// Core and transfer hold the app's logic and run in plain Node tests, so they may import only
// what is listed here: never React, Expo, React Native or `ui`. Core may not import transfer.
const packages = '@noble/hashes/|lz-string$|qrcode$';
const pureLogic = (folder, siblings) => ({
  files: [`src/${folder}/**/*.{ts,tsx}`],
  rules: {
    'no-restricted-imports': ['error', { patterns: [{
      regex: `^(?!\\./[\\w-]+$|\\.\\./(?:${siblings})(?:/[\\w-]+)?$|${packages})`,
      message: `src/${folder} must stay free of UI and platform imports (AGENTS.md).`,
    }] }],
    'no-restricted-syntax': ['error', {
      // qrcode's inner modules have no types, so they are loaded with require.
      selector: "ImportExpression, CallExpression[callee.name='require']:not([arguments.0.value=/^qrcode\\b/])",
      message: `Use a plain import in src/${folder}, so the import rule can check it.`,
    }],
  },
});

module.exports = defineConfig([
  expoConfig,
  pureLogic('core', 'generated'),
  pureLogic('transfer', 'generated|core'),
  {
    ignores: ['dist/*'],
  },
]);
