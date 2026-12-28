export type Lang = 'de' | 'it' | 'en';

export type TrackId = 'home' | 'method' | 'about' | 'sessions' | 'contact';

export type ChoreographyId =
  | 'apertura'
  | 'corrente'
  | 'raccolta'
  | 'pulsazione'
  | 'incontro';

export interface SessionItem {
  title: string;
  detail: string;
}

export interface TrackContent {
  navLabel: string;
  choreographyName: string;
  eyebrow: string;
  heading: string;
  subtitle?: string;
  body: string;
  tags?: string[];
  quote?: string;
  items?: SessionItem[];
  ctaLabel?: string;
  ctaTarget?: TrackId;
  locationLine?: string;
}

export interface UiStrings {
  htmlTitle: string;
  regionLabel: string;
  mixerBrandSub: string;
  sideLabel: string;
  ringArcTop: string;
  ringArcBottom: string;
  playLabel: string;
  pauseLabel: string;
  soundLabel: string;
  rpmLabel: string;
  choreoPrefix: string;
  copyEmail: string;
  copiedEmail: string;
  writeEmail: string;
  languagesSpoken: string;
  channelPrefix: string;
  hintKeys: string;
}

export interface TrackMeta {
  id: TrackId;
  number: string;
  choreography: ChoreographyId;
  /** Tonearm landing angle in degrees for this track */
  tonearmDeg: number;
  /** Distinct vibrant warm LED & vinyl accent tint */
  accentHex: string;
  /** Secondary warm ambient aura tint for the plinth glow */
  glowHex: string;
}

export const CONTACT_INFO = {
  name: 'Katrin Unterhofer',
  email: 'kontakt@katrin-unterhofer.it',
  regionDe: 'Meran · Südtirol',
  regionIt: 'Merano · Alto Adige',
  regionEn: 'Merano · South Tyrol',
};

export const TRACKS: TrackMeta[] = [
  {
    id: 'home',
    number: '01',
    choreography: 'apertura',
    tonearmDeg: 1.5,
    accentHex: '#ff5d3a',
    glowHex: '#ff964f',
  },
  {
    id: 'method',
    number: '02',
    choreography: 'corrente',
    tonearmDeg: -2.0,
    accentHex: '#f59f1d',
    glowHex: '#ffbe47',
  },
  {
    id: 'about',
    number: '03',
    choreography: 'raccolta',
    tonearmDeg: -5.5,
    accentHex: '#e6426d',
    glowHex: '#ff8298',
  },
  {
    id: 'sessions',
    number: '04',
    choreography: 'pulsazione',
    tonearmDeg: -9.0,
    accentHex: '#1fa37c',
    glowHex: '#f5b041',
  },
  {
    id: 'contact',
    number: '05',
    choreography: 'incontro',
    tonearmDeg: -12.5,
    accentHex: '#f06c2e',
    glowHex: '#ff9e57',
  },
];

export const UI_STRINGS: Record<Lang, UiStrings> = {
  de: {
    htmlTitle: 'Katrin Unterhofer — Zertifizierte Rio Abierto Trainerin',
    regionLabel: 'SÜDTIROL',
    mixerBrandSub: 'RÍO ABIERTO · SÜDTIROL',
    sideLabel: 'SEITE A',
    ringArcTop: 'RÍO ABIERTO · KATRIN UNTERHOFER · MERAN · SÜDTIROL',
    ringArcBottom: 'BEWEGUNG · MUSIK · ATEM · PRÄSENZ · LEBENSFREUDE',
    playLabel: 'Drehen',
    pauseLabel: 'Pause',
    soundLabel: 'Klang',
    rpmLabel: 'RPM',
    choreoPrefix: 'CHOREOGRAFIE',
    copyEmail: 'Kopieren',
    copiedEmail: 'Kopiert',
    writeEmail: 'E-Mail schreiben',
    languagesSpoken: 'DE · IT · EN',
    channelPrefix: 'CH',
    hintKeys: 'Platte scratchen · Tasten 1–5 · Leertaste',
  },
  it: {
    htmlTitle: 'Katrin Unterhofer — Istruttrice Certificata Rio Abierto',
    regionLabel: 'ALTO ADIGE',
    mixerBrandSub: 'RÍO ABIERTO · ALTO ADIGE',
    sideLabel: 'LATO A',
    ringArcTop: 'RÍO ABIERTO · KATRIN UNTERHOFER · MERANO · ALTO ADIGE',
    ringArcBottom: 'MOVIMENTO · MUSICA · RESPIRO · PRESENZA · VITALITÀ',
    playLabel: 'Avvia',
    pauseLabel: 'Pausa',
    soundLabel: 'Suono',
    rpmLabel: 'RPM',
    choreoPrefix: 'COREOGRAFIA',
    copyEmail: 'Copia',
    copiedEmail: 'Copiata',
    writeEmail: 'Scrivi e-mail',
    languagesSpoken: 'DE · IT · EN',
    channelPrefix: 'CH',
    hintKeys: 'Scratcha il disco · Tasti 1–5 · Spazio',
  },
  en: {
    htmlTitle: 'Katrin Unterhofer — Certified Rio Abierto Trainer',
    regionLabel: 'SOUTH TYROL',
    mixerBrandSub: 'RÍO ABIERTO · SOUTH TYROL',
    sideLabel: 'SIDE A',
    ringArcTop: 'RÍO ABIERTO · KATRIN UNTERHOFER · MERANO · SOUTH TYROL',
    ringArcBottom: 'MOVEMENT · MUSIC · BREATH · PRESENCE · VITALITY',
    playLabel: 'Spin',
    pauseLabel: 'Pause',
    soundLabel: 'Sound',
    rpmLabel: 'RPM',
    choreoPrefix: 'CHOREOGRAPHY',
    copyEmail: 'Copy',
    copiedEmail: 'Copied',
    writeEmail: 'Send Email',
    languagesSpoken: 'DE · IT · EN',
    channelPrefix: 'CH',
    hintKeys: 'Scratch the record · Keys 1–5 · Space',
  },
};

export const CONTENT: Record<Lang, Record<TrackId, TrackContent>> = {
  de: {
    home: {
      navLabel: 'Start',
      choreographyName: 'Öffnung',
      eyebrow: 'Zertifizierte Rio Abierto Trainerin',
      heading: 'Katrin Unterhofer',
      body: 'Bewegung, Musik und bewusste Präsenz — ein lebendiger Raum im Kreis, um neue Kraft, Leichtigkeit und den eigenen Fluss zu spüren.',
      locationLine: CONTACT_INFO.regionDe,
      ctaLabel: 'Angebote entdecken',
      ctaTarget: 'sessions',
    },
    method: {
      navLabel: 'Methode',
      choreographyName: 'Fluss',
      eyebrow: 'Buenos Aires · Seit 1966',
      heading: 'Río Abierto',
      subtitle: '„Offener Fluss“',
      body: 'Ein psychokörperliches Bewegungssystem nach María Adela Palcos. Geleitete und freie Bewegung im Kreis, sorgfältig ausgewählte Musik, Atem, Stimme und Entspannung lösen Blockaden und wecken Lebensfreude.',
      tags: ['Bewegung', 'Musik', 'Atem & Stimme', 'Entspannung'],
    },
    about: {
      navLabel: 'Katrin',
      choreographyName: 'Einkehr',
      eyebrow: 'Begleitung & Haltung',
      heading: 'Über mich',
      body: 'Als zertifizierte Rio-Abierto-Trainerin begleite ich Gruppen in Südtirol dabei, Verspannungen abzulegen, den eigenen Rhythmus neu zu entdecken und im Körper anzukommen.',
      quote: '„Keine Schritte auswendig lernen — sondern dem eigenen Fluss vertrauen.“',
      locationLine: CONTACT_INFO.regionDe,
    },
    sessions: {
      navLabel: 'Kurse',
      choreographyName: 'Rhythmus',
      eyebrow: 'Gruppen & Workshops',
      heading: 'Bewegung im Kreis',
      body: '',
      items: [
        {
          title: 'Wöchentliche Gruppen',
          detail: 'Fortlaufende Bewegungsabende in Meran & Umgebung',
        },
        {
          title: 'Themen-Workshops',
          detail: 'Intensiv-Einheiten zu Musik, Atem & freiem Ausdruck',
        },
        {
          title: 'Offen für alle',
          detail: 'Keine Vorkenntnisse nötig — jedes Alter willkommen',
        },
      ],
      ctaLabel: 'Termine anfragen',
      ctaTarget: 'contact',
    },
    contact: {
      navLabel: 'Kontakt',
      choreographyName: 'Begegnung',
      eyebrow: 'Anmeldung & Fragen',
      heading: 'In Kontakt kommen',
      body: 'Für aktuelle Kurstermine, eine Schnupperstunde oder Workshop-Anfragen freue ich mich über deine Nachricht.',
      locationLine: CONTACT_INFO.regionDe,
    },
  },
  it: {
    home: {
      navLabel: 'Inizio',
      choreographyName: 'Apertura',
      eyebrow: 'Istruttrice Certificata Rio Abierto',
      heading: 'Katrin Unterhofer',
      body: 'Movimento, musica e presenza consapevole — uno spazio vivo in cerchio per ritrovare energia, leggerezza e il proprio flusso naturale.',
      locationLine: CONTACT_INFO.regionIt,
      ctaLabel: 'Scopri gli incontri',
      ctaTarget: 'sessions',
    },
    method: {
      navLabel: 'Metodo',
      choreographyName: 'Corrente',
      eyebrow: 'Buenos Aires · Dal 1966',
      heading: 'Río Abierto',
      subtitle: '«Fiume Aperto»',
      body: 'Un sistema psicocorporeo fondato da María Adela Palcos. Movimento guidato ed espressivo in cerchio, musica scelta con cura, respiro, voce e rilassamento sciolgono tensioni e risvegliano vitalità.',
      tags: ['Movimento', 'Musica', 'Respiro & Voce', 'Rilassamento'],
    },
    about: {
      navLabel: 'Katrin',
      choreographyName: 'Raccolta',
      eyebrow: 'Guida & Presenza',
      heading: 'Chi sono',
      body: 'Come istruttrice certificata Rio Abierto, accompagno gruppi in Alto Adige a lasciare andare le tensioni, riscoprire il proprio ritmo e abitare il corpo con gioia.',
      quote: '«Nessun passo da memorizzare — ma fiducia nel proprio flusso.»',
      locationLine: CONTACT_INFO.regionIt,
    },
    sessions: {
      navLabel: 'Incontri',
      choreographyName: 'Pulsazione',
      eyebrow: 'Gruppi & Laboratori',
      heading: 'Movimento in cerchio',
      body: '',
      items: [
        {
          title: 'Gruppi settimanali',
          detail: 'Incontri regolari di movimento a Merano e dintorni',
        },
        {
          title: 'Laboratori tematici',
          detail: 'Sessioni intensive tra musica, respiro ed espressione',
        },
        {
          title: 'Aperto a tutti',
          detail: 'Nessuna esperienza richiesta — benvenuta ogni età',
        },
      ],
      ctaLabel: 'Richiedi date',
      ctaTarget: 'contact',
    },
    contact: {
      navLabel: 'Contatti',
      choreographyName: 'Incontro',
      eyebrow: 'Iscrizioni & Info',
      heading: 'Mettiamoci in contatto',
      body: 'Per le prossime date dei corsi, una lezione di prova o richieste di laboratori, scrivimi liberamente.',
      locationLine: CONTACT_INFO.regionIt,
    },
  },
  en: {
    home: {
      navLabel: 'Home',
      choreographyName: 'Opening',
      eyebrow: 'Certified Rio Abierto Trainer',
      heading: 'Katrin Unterhofer',
      body: 'Movement, music, and mindful presence — a living circle space to restore vitality, ease, and your own natural flow.',
      locationLine: CONTACT_INFO.regionEn,
      ctaLabel: 'Explore sessions',
      ctaTarget: 'sessions',
    },
    method: {
      navLabel: 'Method',
      choreographyName: 'River Flow',
      eyebrow: 'Buenos Aires · Since 1966',
      heading: 'Río Abierto',
      subtitle: '“Open River”',
      body: 'A psycho-corporeal movement system founded by María Adela Palcos. Guided and expressive circle movement, curated music, breath, voice, and deep relaxation release tension and awaken joy.',
      tags: ['Movement', 'Music', 'Breath & Voice', 'Relaxation'],
    },
    about: {
      navLabel: 'Katrin',
      choreographyName: 'Gathering',
      eyebrow: 'Practice & Approach',
      heading: 'About Me',
      body: 'As a certified Rio Abierto trainer in South Tyrol, I guide groups to let go of muscular tension, rediscover their natural rhythm, and feel at home in their body.',
      quote: '“No steps to memorize — simply trust your own flow.”',
      locationLine: CONTACT_INFO.regionEn,
    },
    sessions: {
      navLabel: 'Sessions',
      choreographyName: 'Pulse',
      eyebrow: 'Groups & Workshops',
      heading: 'Moving in Circle',
      body: '',
      items: [
        {
          title: 'Weekly Groups',
          detail: 'Ongoing weekly movement sessions in Merano & area',
        },
        {
          title: 'Themed Workshops',
          detail: 'Deep-dive sessions exploring music, breath & voice',
        },
        {
          title: 'Open to Everyone',
          detail: 'No dance experience needed — all ages welcome',
        },
      ],
      ctaLabel: 'Inquire for dates',
      ctaTarget: 'contact',
    },
    contact: {
      navLabel: 'Contact',
      choreographyName: 'Invitation',
      eyebrow: 'Booking & Inquiries',
      heading: 'Get in Touch',
      body: 'For upcoming session dates, a trial evening, or workshop inquiries, I would love to hear from you.',
      locationLine: CONTACT_INFO.regionEn,
    },
  },
};
