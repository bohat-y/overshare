import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [cloudflare()],
  // Relative URLs, so the build works from any folder or host.
  base: './',
  build: {
    target: 'es2023',
    // three.js is a single large dependency; it is loaded lazily.
    chunkSizeWarningLimit: 900,
  },
  // The pages belong to the browser build only; the Worker has its own entry in cloudflare.config.ts.
  environments: {
    client: { build: { rolldownOptions: { input: ['index.html', 'about.html', 'market.html'] } } },
  },
  worker: { format: 'es' },
});
