// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', '.expo/*', 'node_modules/*'],
  },
  {
    // Optional require() for native degrade paths
    files: [
      'src/lib/native/**/*.{js,ts,tsx}',
      'src/lib/storage.ts',
      'src/lib/auth/secure-tokens.ts',
      'src/lib/api/download-service.ts',
      'src/lib/notifications/quest-reminders.ts',
    ],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
]);
