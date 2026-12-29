import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { build } from 'vite';
import { INFO, INSTAGRAM, SITE, canonical } from '../src/site.ts';
import { CONTACT_INFO, CONTENT, VOICES, UI_STRINGS, cardsOfPage } from '../src/data/content.ts';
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
  if (CONTACT_INFO.email) assert.match(CONTACT_INFO.email, /^\S+@\S+$/);
});

test('each language ships its own crawlable page, share metadata and working asset paths', async () => {
  const { output } = await build({ logLevel: 'silent', build: { write: false } });
  const files = new Map(output.map(asset => [asset.fileName, asset.source]));
  const map = files.get('sitemap.xml'), summary = files.get('llms.txt');
  assert.match(summary, /Katrin Unterhofer[\s\S]*Río Abierto[\s\S]*Bozen \/ Bolzano/);
  assert.ok(summary.includes(INSTAGRAM));
  assert.equal(map.match(/<loc>/g).length, LANGUAGES.length);
  for (const lang of LANGUAGES) {
    const html = files.get(lang + '/index.html'), url = canonical(lang);
    const ui = UI_STRINGS[lang];
    for (const text of [ui.arrivalQuestion, ui.firstSession, INFO[lang].intro, INSTAGRAM,
      '<html lang="' + lang + '"', '<title>' + ui.htmlTitle + '</title>',
      'rel="canonical" href="' + url + '"', 'property="og:url" content="' + url + '"',
      'name="description" content="' + ui.metaDescription + '"']) {
      assert.ok(html.includes(text), text);
    }
    assert.ok(map.includes('<loc>' + url + '</loc>'));
    assert.ok(summary.includes(url));
    for (const code of LANGUAGES) {
      const pair = 'hreflang="' + code + '" href="' + canonical(code) + '"';
      assert.ok(html.includes(pair));
      assert.equal(map.split(pair).length - 1, LANGUAGES.length);
    }
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
    const entity = type => graph.find(item => item['@type'] === type);
    assert.deepEqual(entity('WebSite').inLanguage, LANGUAGES);
    assert.equal(entity('WebPage').inLanguage, lang);
    assert.equal(entity('Service').provider['@id'], entity('Person')['@id']);
    assert.equal(entity('Service').areaServed.name, INFO[lang].city);
    assert.ok(html.includes(entity('Service').description));
    assert.deepEqual(entity('Person').sameAs, [INSTAGRAM]);
    for (const [, ref] of html.matchAll(/(?:src|href)="([^"]*assets\/[^"]+)"/g)) {
      const path = new URL(ref, url).href;
      assert.ok(path.startsWith(SITE) && files.has(path.slice(SITE.length)), path);
    }
    assert.doesNotMatch(html, /\[\[\w+\]\]|\.mp3|<script[^>]+src="https?:|<link rel="(?:preload|stylesheet)"[^>]+href="https?:/);
  }
  for (const file of [summary, files.get('index.html'), ...LANGUAGES.map(code => files.get(code + '/index.html'))]) {
    assert.doesNotMatch(file, /kontakt@katrin-unterhofer|knowsLanguage|SportsActivityLocation|GeoCoordinates/);
  }
  assert.equal(files.has('privacy.html'), Boolean(CONTACT_INFO.address && CONTACT_INFO.email));
  assert.match(readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8'), /Sitemap:.*sitemap.xml/);
  assert.deepEqual(BROWSER_CREDITS, CREDITS);
});
