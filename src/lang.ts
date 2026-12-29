import type { Lang } from './data/content';

/** The language in the address, or else the one of the browser. */
export function detectInitialLang(): Lang {
  const param = new URLSearchParams(window.location.search).get('lang');
  if (param === 'de' || param === 'it' || param === 'en') {
    return param;
  }
  const path = location.pathname.match(/\/(de|it|en)\/(?:index\.html)?$/);
  if (path) return path[1] as Lang;
  const nav = (navigator.language || 'de').toLowerCase();
  if (nav.startsWith('it')) return 'it';
  if (nav.startsWith('en')) return 'en';
  return 'de';
}
