import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@tech-pulse/shared': fileURLToPath(new URL('../../shared', import.meta.url).href),
    },
  },
  test: {
    include: ['test/**/*.test.ts'],
  },
});
