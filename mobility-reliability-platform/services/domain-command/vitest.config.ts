import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    testTimeout: 15_000,
    include: ['test/**/*.test.ts', 'test/**/*.test.mjs'],
    environment: 'node',
    fileParallelism: false,
    maxWorkers: 1,
  },
});
