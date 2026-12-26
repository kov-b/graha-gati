import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['tests/**/*.test.ts'],
    css: false,
    restoreMocks: true,
    // the code tests share one file of recorded answers
    fileParallelism: false,
  },
});
