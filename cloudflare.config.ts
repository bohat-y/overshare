import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'overshare',
    entrypoint: './worker/index.ts',
    compatibilityDate: '2026-12-24',
    assets: { notFoundHandling: '404-page', runWorkerFirst: ['/api/*'] },
    // nobody's visit is worth a log line
    observability: { enabled: false },
  },
});
