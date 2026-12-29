import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { CONTACT_INFO } from './src/data/content';
import { LANGUAGES } from './src/site';
import { localize, sitemap, summary } from './tools/site.mjs';

export default defineConfig({
  base: './',
  plugins: [{
    name: 'rio-languages',
    enforce: 'post',
    transformIndexHtml(html, context) {
      if (!context.server || !html.includes('[[head]]')) return html;
      const path = context.originalUrl?.split('?')[0];
      const lang = LANGUAGES.find(code => path === '/' + code + '/');
      return localize(html, lang ?? 'de', Boolean(lang));
    },
    generateBundle(_, bundle) {
      const index = bundle['index.html'];
      if (index?.type !== 'asset') this.error('Missing landing page template');
      const html = String(index.source);
      // Reuse the compiled entry and all hashed assets from each language directory.
      index.source = localize(html, 'de', false);
      for (const lang of LANGUAGES) {
        this.emitFile({ type: 'asset', fileName: lang + '/index.html',
          source: localize(html.replaceAll('"./assets/', '"../assets/'), lang) });
      }
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap() });
      this.emitFile({ type: 'asset', fileName: 'llms.txt', source: summary() });
    },
  }],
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
    // The legal page needs both contact fields.
    rollupOptions: { input: ['index.html', ...(CONTACT_INFO.address && CONTACT_INFO.email ? ['privacy.html'] : [])] },
  },
});
