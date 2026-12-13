/** @type {import('jest').Config} */
module.exports = {
  projects: [
    {
      displayName: 'unit',
      preset: 'jest-expo/ios',
      testMatch: ['<rootDir>/src/**/*.test.{ts,tsx}'],
      setupFiles: [
        '<rootDir>/jest.setup.ts',
        '<rootDir>/node_modules/react-native-gesture-handler/jestSetup.js',
      ],
      setupFilesAfterEnv: ['<rootDir>/jest.setup-after-env.ts'],
      // Reanimated's resolver picks its non-native (JS) implementation, which its mock needs to load.
      resolver: 'react-native-reanimated/jest/resolver',
      moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
    },
    {
      // Hits the disposable npm-test container only. Run via `npm run test:integration`.
      displayName: 'integration',
      preset: 'jest-expo/node',
      testMatch: ['<rootDir>/tests/integration/**/*.test.ts'],
      // Real network plus nginx reloads on npm-test, and a cold transform cache after edits.
      // (testTimeout isn't a per-project option, so it's set in this file.)
      setupFilesAfterEnv: ['<rootDir>/jest.setup-integration.ts'],
      setupFiles: ['<rootDir>/jest.setup.ts'],
      moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
    },
  ],
};
