import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { CONTACT_INFO } from './src/data/content';

export default defineConfig({
  base: './',
  resolve: {
    alias: {
      // Browser builds lazy-load non-opening scores; Node tests import src/records.ts directly.
      './records.ts': fileURLToPath(new URL('./src/records.browser.ts', import.meta.url)),
      './records': fileURLToPath(new URL('./src/records.browser.ts', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist',
    assetsInlineLimit: 8192,
    // The legal page has to say who answers for the site, so it waits for the address.
    rollupOptions: { input: ['index.html', ...(CONTACT_INFO.address ? ['privacy.html'] : [])] },
  },
});
