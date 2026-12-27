import { defineConfig } from 'vitest/config';

// A relative base lets the same build work at any path, including GitHub Pages.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 2000 },
  test: { include: ['src/**/*.test.ts', 'herramientas/**/*.test.mjs'] },
});
