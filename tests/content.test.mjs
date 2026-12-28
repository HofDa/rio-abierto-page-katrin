import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CONTACT_INFO, CONTENT, VOICES, cardsOfPage } from '../src/data/content.ts';
import { PRIVACY } from '../src/data/privacy.ts';
import { CREDITS as BROWSER_CREDITS } from '../src/records.browser.ts';
import { CREDITS } from '../src/records.ts';

const LANGUAGES = ['de', 'it', 'en'];
const words = Object.fromEntries(LANGUAGES.map(lang => [lang, 'Example ' + lang]));

test('without a photo and voices the pages stay as they are', () => {
  for (const lang of LANGUAGES) for (const page of Object.keys(CONTENT[lang])) {
    assert.deepEqual(cardsOfPage(lang, page, false, []), CONTENT[lang][page].cards);
  }
});

test('the photo opens the page about Katrin and no other', () => {
  for (const lang of LANGUAGES) for (const page of Object.keys(CONTENT[lang])) {
    const cards = cardsOfPage(lang, page, true, []);
    assert.equal(Boolean(cards[0].photo), page === 'about');
    assert.equal(cards.filter(card => card.photo).length, page === 'about' ? 1 : 0);
  }
});

test('voices come after the first card, before the invitation, and only on their page', () => {
  const voices = ['sessions', 'about'].map(page => ({ page, name: 'Example', words }));
  for (const lang of LANGUAGES) {
    for (const page of ['sessions', 'about']) {
      const cards = cardsOfPage(lang, page, true, voices);
      assert.equal(cards.findIndex(card => card.spoken), 1);
      assert.ok(cards[1].lead.includes(words[lang]));
      assert.ok(cards.findIndex(card => card.go) > 1);
    }
    assert.deepEqual(cardsOfPage(lang, 'home', true, voices), CONTENT[lang].home.cards);
  }
  assert.ok(VOICES.every(({ name, words }) => name && LANGUAGES.every(lang => words[lang])));
});

test('the legal page says the same in every language', () => {
  const shape = lang => PRIVACY[lang].sections.map(({ text, link }) => [text.length, link?.href]);
  for (const lang of LANGUAGES) assert.deepEqual(shape(lang), shape('de'));
});

test('the page loads nothing from other companies', () => {
  const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
  for (const sheet of ['src/styles.css', 'src/fonts.css', 'src/privacy.css']) {
    assert.doesNotMatch(read(sheet), /(url\(|@import )['"]?(https?:)?\/\//);
  }
  for (const page of ['index.html', 'privacy.html']) {
    // Strip non-fetching canonical/alternate links to the site itself and external links inside noscript.
    const clean = read(page)
      .replace(/<noscript>[\s\S]*?<\/noscript>/g, '')
      .replace(/<link\s+rel="(canonical|alternate)"[^>]*href="https:\/\/hofda\.github\.io\/rio-abierto-page-katrin\/[^"]*"[^>]*>/g, '');
    assert.doesNotMatch(clean, /(href|src)="(https?:)?\/\//);
  }
  assert.match(CONTACT_INFO.email, /^\S+@\S+$/);
});

test('structured data and discovery files are valid for SEO and GEO', () => {
  const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
  const html = read('index.html');
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(match, 'index.html contains JSON-LD');
  const data = JSON.parse(match[1]);
  const types = new Set(data['@graph'].map(item => item['@type']));
  for (const needed of ['WebSite', 'Person', 'SportsActivityLocation', 'Course', 'FAQPage']) {
    assert.ok(types.has(needed), 'JSON-LD includes ' + needed);
  }
  assert.match(read('public/robots.txt'), /Sitemap:\s+https:\/\/hofda\.github\.io\/rio-abierto-page-katrin\/sitemap\.xml/);
  assert.match(read('public/sitemap.xml'), /hreflang="de"[\s\S]*hreflang="it"[\s\S]*hreflang="en"/);
  assert.match(read('public/llms.txt'), /Katrin Unterhofer[\s\S]*Río Abierto[\s\S]*Bozen \/ Bolzano/);
  assert.deepEqual(BROWSER_CREDITS, CREDITS, 'lazy browser credits stay in sync with score files');
});
