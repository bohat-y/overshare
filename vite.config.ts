import { defineConfig } from 'vite';

export default defineConfig({
  // Relative URLs, so the build works from any folder or host.
  base: './',
  build: {
    target: 'es2023',
    // three.js is a single large dependency; it is loaded lazily.
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      input: ['index.html', 'about.html', 'market.html'],
    },
  },
  worker: { format: 'es' },
});
