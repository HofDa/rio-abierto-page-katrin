import { CONTACT_INFO, UI_STRINGS, type Lang } from './data/content.ts';

export const SITE = 'https://hofda.github.io/rio-abierto-page-katrin/';
export const LANGUAGES: Lang[] = ['de', 'it', 'en'];
export const INSTAGRAM = `https://www.instagram.com/${CONTACT_INFO.instagram}/`;

export const INFO = {
  de: {
    city: 'Bozen', region: 'Südtirol', locale: 'de_IT', close: 'Schließen',
    job: 'Zertifizierte Río Abierto Trainerin',
    name: 'Río Abierto in Bozen',
    intro: 'Katrin Unterhofer leitet jede Woche eine Río Abierto Gruppe in Bozen, Südtirol. Als zertifizierte Trainerin begleitet sie dich bei deinen ersten Schritten.',
    practice: 'Was machen wir?',
    movement: 'Wir bewegen uns zu Musik im Kreis. Atem, Stimme und Entspannung gehören dazu. Du kannst in deinem eigenen Rhythmus mitmachen.',
    join: 'Wie kann ich dabei sein?',
    invitation: 'Schreib Katrin auf Instagram und frag nach dem nächsten Termin, dem Treffpunkt und dem Preis. Neue Gesichter sind willkommen.',
    more: 'Workshops, Retreats und Stunden auf Anfrage.',
    image: 'Plattenspieler mit einem Mosaikring für Río Abierto in Bozen',
  },
  it: {
    city: 'Bolzano', region: 'Alto Adige', locale: 'it_IT', close: 'Chiudi',
    job: 'Istruttrice certificata di Río Abierto',
    name: 'Río Abierto a Bolzano',
    intro: 'Katrin Unterhofer, istruttrice certificata di Río Abierto, guida un gruppo ogni settimana a Bolzano, in Alto Adige.',
    practice: 'Cosa facciamo?',
    movement: 'Ci muoviamo in cerchio a ritmo di musica. Usiamo il respiro e la voce e ci prendiamo del tempo per rilassarci. Puoi seguire il tuo ritmo.',
    join: 'Come posso partecipare?',
    invitation: 'Scrivi a Katrin su Instagram per conoscere la prossima data, il luogo e il costo. Puoi partecipare anche se è la tua prima volta.',
    more: 'Laboratori, ritiri e lezioni su richiesta.',
    image: 'Giradischi circondato da un mosaico per Río Abierto a Bolzano',
  },
  en: {
    city: 'Bolzano', region: 'South Tyrol', locale: 'en_GB', close: 'Close',
    job: 'Certified Río Abierto trainer',
    name: 'Río Abierto in Bolzano',
    intro: 'Katrin Unterhofer is a certified Río Abierto trainer. She leads a weekly movement group in Bolzano, South Tyrol.',
    practice: 'What happens in a session?',
    movement: 'We move in a circle to music, explore breath and voice, and take time to relax. You can move at your own pace.',
    join: 'How do I join?',
    invitation: 'Message Katrin on Instagram for the next date, meeting place and price. First-time visitors are welcome.',
    more: 'Workshops, retreats and sessions are available on request.',
    image: 'A mosaic ring around a record player for Río Abierto in Bolzano',
  },
};

export function canonical(lang: Lang) {
  return SITE + lang + '/';
}

export function structuredData(lang: Lang) {
  const info = INFO[lang], ui = UI_STRINGS[lang];
  const website = { '@id': SITE + '#website' };
  const person = { '@id': SITE + '#katrin' };
  const service = { '@id': SITE + '#group' };
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', ...website, url: SITE, name: 'Katrin Unterhofer · Río Abierto',
        inLanguage: LANGUAGES, publisher: person },
      { '@type': 'WebPage', '@id': canonical(lang) + '#page', url: canonical(lang), name: ui.htmlTitle,
        description: ui.metaDescription, isPartOf: website, inLanguage: lang, about: person, mainEntity: service },
      { '@type': 'Person', ...person, name: CONTACT_INFO.name, jobTitle: info.job,
        url: SITE, sameAs: [INSTAGRAM], description: info.intro },
      { '@type': 'Service', ...service, name: info.name, provider: person, serviceType: 'Río Abierto',
        description: info.movement, areaServed: { '@type': 'City', name: info.city,
          containedInPlace: { '@type': 'AdministrativeArea', name: info.region,
            containedInPlace: { '@type': 'Country', name: 'Italy' } } } },
    ],
  };
}
