import type { Lang } from './content';

interface Section {
  title: string;
  text: string[];
  link?: { label: string; href: string };
}

interface PrivacyText {
  title: string;
  back: string;
  responsible: string;
  vatNumber: string;
  sections: Section[];
}

const GITHUB = 'https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement';
const GARANTE = 'https://www.garanteprivacy.it/';

/** This describes what the site really does. Whoever adds a form, a map, a video or statistics has to add it here too. */
export const PRIVACY: Record<Lang, PrivacyText> = {
  de: {
    title: 'Rechtliches',
    back: 'Zurück zur Seite',
    responsible: 'Verantwortlich für diese Seite',
    vatNumber: 'MwSt.-Nr.',
    sections: [
      {
        title: 'Wenn du die Seite besuchst',
        text: [
          'Diese Seite setzt keine Cookies, zählt keine Besuche und zeigt keine Werbung. Was du hier antippst, wird nicht gespeichert. Schriften, Bilder und Musik kommen vom selben Ort wie die Seite.',
          'Die Seite liegt bei GitHub Pages, einem Dienst von GitHub, Inc. in den USA. GitHub speichert aus Sicherheitsgründen die IP-Adressen der Besucherinnen und Besucher. Grundlage ist das berechtigte Interesse an einer sicheren Seite (Art. 6 Abs. 1 lit. f DSGVO). GitHub nimmt am EU-U.S. Data Privacy Framework teil.',
        ],
        link: { label: 'Datenschutz bei GitHub', href: GITHUB },
      },
      {
        title: 'Wenn du schreibst',
        text: [
          'Deine Nachricht und deine Adresse werden nur verwendet, um dir zu antworten und deine Teilnahme zu vereinbaren (Art. 6 Abs. 1 lit. b DSGVO). Sie werden gelöscht, sobald sie nicht mehr gebraucht werden und kein Gesetz verlangt, sie aufzubewahren.',
        ],
      },
      {
        title: 'Links zu anderen Seiten',
        text: [
          'Die Seite verweist auf Instagram und auf die Quellen der Musik. Erst wenn du einen Link antippst, erfährt die andere Seite von dir. Dort gelten ihre eigenen Regeln.',
        ],
      },
      {
        title: 'Deine Rechte',
        text: [
          'Du kannst jederzeit fragen, welche Daten es über dich gibt, und sie berichtigen, löschen, einschränken oder übertragen lassen. Du kannst auch widersprechen, dass sie verwendet werden. Schreib dazu an die Adresse oben.',
          'Beschwerden nimmt die italienische Datenschutzbehörde entgegen.',
        ],
        link: { label: 'Garante per la protezione dei dati personali', href: GARANTE },
      },
    ],
  },
  it: {
    title: 'Note legali e privacy',
    back: 'Torna al sito',
    responsible: 'Titolare del sito',
    vatNumber: 'P. IVA',
    sections: [
      {
        title: 'Quando visiti il sito',
        text: [
          'Questo sito non usa cookie, non conta le visite e non mostra pubblicità. Ciò che tocchi qui non viene salvato. Caratteri, immagini e musica arrivano dallo stesso posto del sito.',
          'Il sito si trova su GitHub Pages, un servizio di GitHub, Inc. negli Stati Uniti. Per motivi di sicurezza GitHub registra gli indirizzi IP di chi lo visita. La base giuridica è il legittimo interesse a offrire un sito sicuro (art. 6, par. 1, lett. f GDPR). GitHub aderisce al Data Privacy Framework UE-USA.',
        ],
        link: { label: 'Privacy di GitHub', href: GITHUB },
      },
      {
        title: 'Quando scrivi',
        text: [
          'Il tuo messaggio e il tuo indirizzo servono solo per risponderti e per concordare la tua partecipazione (art. 6, par. 1, lett. b GDPR). Vengono cancellati quando non servono più e nessuna legge chiede di conservarli.',
        ],
      },
      {
        title: 'Link ad altri siti',
        text: [
          'Il sito rimanda a Instagram e alle fonti della musica. L’altro sito riceve i tuoi dati solo quando apri un link. Lì valgono le sue regole.',
        ],
      },
      {
        title: 'I tuoi diritti',
        text: [
          'Puoi chiedere in ogni momento quali dati ci sono su di te e farli correggere, cancellare, limitare o trasferire. Puoi anche opporti al loro uso. Scrivi all’indirizzo qui sopra.',
          'I reclami si presentano al Garante.',
        ],
        link: { label: 'Garante per la protezione dei dati personali', href: GARANTE },
      },
    ],
  },
  en: {
    title: 'Legal and privacy',
    back: 'Back to the page',
    responsible: 'Responsible for this site',
    vatNumber: 'VAT no.',
    sections: [
      {
        title: 'When you visit',
        text: [
          'This site sets no cookies, counts no visits and shows no advertising. What you tap here is not stored. Fonts, pictures and music come from the same place as the page.',
          'The site is hosted on GitHub Pages, a service of GitHub, Inc. in the USA. GitHub logs the IP addresses of visitors for security purposes. The legal basis is the legitimate interest in a safe site (Art. 6(1)(f) GDPR). GitHub takes part in the EU-U.S. Data Privacy Framework.',
        ],
        link: { label: 'Privacy at GitHub', href: GITHUB },
      },
      {
        title: 'When you write',
        text: [
          'Your message and your address are only used to answer you and to arrange your visit (Art. 6(1)(b) GDPR). They are deleted once they are no longer needed and no law asks to keep them.',
        ],
      },
      {
        title: 'Links to other sites',
        text: [
          'The site links to Instagram and to the sources of the music. The other site only learns about you once you follow a link. Its own rules apply there.',
        ],
      },
      {
        title: 'Your rights',
        text: [
          'You can ask at any time which data there is about you, and have it corrected, deleted, restricted or transferred. You can also object to its use. Write to the address above.',
          'Complaints go to the Italian data protection authority.',
        ],
        link: { label: 'Garante per la protezione dei dati personali', href: GARANTE },
      },
    ],
  },
};
