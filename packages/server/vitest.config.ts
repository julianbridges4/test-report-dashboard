import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Use @trd/shared from source so tests don't need a prior build.
    alias: { '@trd/shared': fileURLToPath(new URL('../shared/src/index.ts', import.meta.url)) },
  },
  test: { environment: 'node' },
});
