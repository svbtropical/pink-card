import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    testTimeout: 10000,
    // Several suites spin up a real in-memory SQLite database and run the
    // migrations in a beforeAll. Under full-suite parallelism that occasionally
    // exceeded the 10s default and vitest SKIPPED the whole file rather than
    // failing it -- which quietly hid 14 tests.
    hookTimeout: 30000,
  },
});
