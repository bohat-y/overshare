import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'overshare',
    entrypoint: './worker/index.ts',
    compatibilityDate: '2026-12-24',
  },
});
