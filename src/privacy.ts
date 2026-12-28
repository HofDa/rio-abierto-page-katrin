import './privacy.css';
import { CONTACT_INFO, type Lang } from './data/content';
import { PRIVACY } from './data/privacy';
import { detectInitialLang } from './lang';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, ...inside: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.append(...inside);
  return node;
}

function link(label: string, href: string): HTMLAnchorElement {
  const a = el('a', label);
  a.href = href;
  return a;
}

const lang = detectInitialLang(), { title, back, responsible, vatNumber, sections } = PRIVACY[lang];
const { name, address, email, vatNumber: number } = CONTACT_INFO;
document.documentElement.lang = lang;
document.title = `${title} — ${name}`;

const nav = el('nav', link(`← ${back}`, `./?lang=${lang}`));
for (const other of ['de', 'it', 'en'] satisfies Lang[]) {
  const a = link(other.toUpperCase(), `?lang=${other}`);
  if (other === lang) a.setAttribute('aria-current', 'page');
  nav.append(a);
}

const lines = [name, address, link(email, `mailto:${email}`), number && `${vatNumber} ${number}`].filter(Boolean);
document.getElementById('privacy')!.append(
  nav,
  el('h1', title),
  el('h2', responsible),
  el('address', ...lines.flatMap((line, i) => (i ? [el('br'), line] : [line]))),
  ...sections.flatMap(({ title, text, link: more }) => [
    el('h2', title),
    ...text.map((words) => el('p', words)),
    ...(more ? [el('p', link(more.label, more.href))] : []),
  ]),
);
