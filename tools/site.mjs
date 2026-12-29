import { CONTACT_INFO, TRACKS, CONTENT, UI_STRINGS } from '../src/data/content.ts';
import { LANGUAGES, INSTAGRAM, INFO, SITE, canonical, structuredData } from '../src/site.ts';

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const versions = [...LANGUAGES.map(lang => [lang, canonical(lang)]), ['x-default', SITE]];

function head(lang) {
  const ui = UI_STRINGS[lang], info = INFO[lang];
  const title = escape(ui.htmlTitle), description = escape(ui.metaDescription);
  const meta = {
    'og:type': 'website', 'og:site_name': 'Katrin Unterhofer · Río Abierto',
    'og:url': canonical(lang), 'og:locale': info.locale, 'og:title': title, 'og:description': description,
    'og:image': SITE + 'preview.jpg', 'og:image:width': '1200', 'og:image:height': '630', 'og:image:alt': info.image,
    'twitter:card': 'summary_large_image', 'twitter:title': title, 'twitter:description': description,
    'twitter:image': SITE + 'preview.jpg', 'twitter:image:alt': info.image,
  };
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}">`,
    `<link rel="canonical" href="${canonical(lang)}">`,
    ...versions.map(([code, url]) => `<link rel="alternate" hreflang="${code}" href="${url}">`),
    `<link rel="sitemap" type="application/xml" href="${SITE}sitemap.xml">`,
    ...Object.entries(meta).map(([name, value]) =>
      `<meta ${name.startsWith('og:') ? 'property' : 'name'}="${name}" content="${value}">`),
    ...LANGUAGES.filter(code => code !== lang).map(code =>
      `<meta property="og:locale:alternate" content="${INFO[code].locale}">`),
    `<script type="application/ld+json">${JSON.stringify(structuredData(lang)).replaceAll('<', '\\u003c')}</script>`,
  ].join('\n    ');
}

export function localize(template, lang, nested = true) {
  const ui = UI_STRINGS[lang], info = INFO[lang];
  const root = nested ? '../' : './';
  const tabs = TRACKS.map(({id, number}) => `<button type="button" class="mixer-btn" role="tab"
    id="track-${id}" data-track="${id}" aria-controls="disc-content" aria-selected="false"
    aria-keyshortcuts="${Number(number)}"><span class="btn-ch" aria-hidden="true">${number}</span>
    <span class="btn-label">${CONTENT[lang][id].navLabel}</span></button>`).join('\n');
  const links = LANGUAGES.map(code => `<a class="lang-btn" data-lang="${code}" lang="${code}" hreflang="${code}"
    aria-label="${{de:'Deutsch', it:'Italiano', en:'English'}[code]}" href="${root}${code}/"${code === lang ? ' aria-current="page"' : ''}>${code.toUpperCase()}</a>`).join('\n');
  const parts = {
    head: head(lang), tabs, links, root, lang, instagram: INSTAGRAM, account: '@' + CONTACT_INFO.instagram,
    ...ui, ...info,
  };
  return template.replace('<!--[[head]]-->', '[[head]]').replace(/\[\[(\w+)\]\]/g, (_, key) => {
    if (!Object.hasOwn(parts, key)) throw new Error('Missing translation for ' + key);
    return parts[key];
  });
}

export function sitemap() {
  const links = versions.map(([code, url]) =>
    `    <xhtml:link rel="alternate" hreflang="${code}" href="${url}" />`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${LANGUAGES.map(lang => `  <url>
    <loc>${canonical(lang)}</loc>
${links}
  </url>`).join('\n')}
</urlset>\n`;
}

export function summary() {
  const { intro, movement, invitation, more } = INFO.en;
  return `# Katrin Unterhofer — Río Abierto in Bozen / Bolzano, South Tyrol, Italy

> ${intro}

${movement}
${more}

## First visit

${invitation}

- [Instagram @${CONTACT_INFO.instagram}](${INSTAGRAM})

## Website languages

${LANGUAGES.map(lang => `- [${UI_STRINGS[lang].htmlTitle}](${canonical(lang)})`).join('\n')}
`;
}
