import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const pk = (n: string) => fileURLToPath(new URL(`./packages/${n}/src/index.ts`, import.meta.url));
export default defineConfig({
  resolve: {
    alias: {
      '@puml/core-parser': pk('core-parser'),
      '@puml/core-model': pk('core-model'),
      '@puml/core-edit': pk('core-edit'),
      '@puml/mapping': pk('mapping'),
      '@puml/renderer': pk('renderer'),
      '@puml/lang-plantuml': pk('lang-plantuml'),
    },
  },
  test: {
    include: ['packages/*/test/**/*.test.ts', 'test/unit/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['packages/core-parser/src/**', 'packages/core-model/src/**', 'packages/core-edit/src/**'],
      thresholds: { lines: 90, branches: 85 },
    },
  },
});
