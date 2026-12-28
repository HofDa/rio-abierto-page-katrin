import { defineConfig } from 'vite';
import { CONTACT_INFO } from './src/data/content';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsInlineLimit: 8192,
    // The legal page has to say who answers for the site, so it waits for the address.
    rollupOptions: { input: ['index.html', ...(CONTACT_INFO.address ? ['privacy.html'] : [])] },
  },
});
