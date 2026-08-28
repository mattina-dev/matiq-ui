import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: ['./test/setup.ts'],
    include: [
      'packages/*/src/**/*.test.{ts,tsx}',
      'test/**/*.test.{ts,tsx}',
    ],
    globals: false,
    coverage: {
      provider: 'v8',
      reportsDirectory: './coverage',
      reporter: ['text', 'html', 'lcov'],
      // Only the shipped source counts toward coverage — test helpers, build
      // config and the demo are not part of the library.
      include: ['packages/*/src/**/*.ts'],
      exclude: ['packages/*/src/**/*.test.ts', 'packages/*/src/**/*.test.tsx'],
    },
  },
});
