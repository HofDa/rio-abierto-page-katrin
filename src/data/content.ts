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
  /** The recordings are cut to length, which their licences ask us to say. */
  excerpt: string;
  copyEmail: string;
  copiedEmail: string;
  writeEmail: string;
  languagesSpoken: string;
  channelPrefix: string;
  hintKeys: string;
  arrivalQuestion: string;
  /** Tired, restless, curious, happy and calm, in the order of FEELINGS. */
  arrivalWords: string[];
  arrivalReplies: string[];
  circleClosed: string;
  stillness: string;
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
  // A placeholder until Katrin has decided on an address.
  email: 'kontakt@katrin-unterhofer.it',
  instagram: 'unterhoferkatrin',
  regionDe: 'Bozen · Südtirol',
  regionIt: 'Bolzano · Alto Adige',
  regionEn: 'Bolzano · South Tyrol',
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
    ringArcTop: 'RÍO ABIERTO · KATRIN UNTERHOFER · BOZEN · SÜDTIROL',
    ringArcBottom: 'BEWEGUNG · MUSIK · ATEM · PRÄSENZ · LEBENSFREUDE',
    playLabel: 'Drehen',
    pauseLabel: 'Pause',
    soundLabel: 'Klang',
    rpmLabel: 'RPM',
    excerpt: 'Ausschnitt',
    copyEmail: 'Kopieren',
    copiedEmail: 'Kopiert',
    writeEmail: 'E-Mail schreiben',
    languagesSpoken: 'DE · IT · EN',
    channelPrefix: 'CH',
    hintKeys: 'Platte scratchen · Tasten 1–5 · Leertaste',
    arrivalQuestion: 'Wie kommst du heute an?',
    arrivalWords: ['müde', 'unruhig', 'neugierig', 'froh', 'ruhig'],
    arrivalReplies: [
      'Dann ganz sanft.',
      'Dann darf es wild sein.',
      'Dann schau, was kommt.',
      'Dann lass es tanzen.',
      'Dann hören wir hin.',
    ],
    circleClosed: 'Jede Stimme hat ihren Platz.',
    stillness: 'Stille · drei Atemzüge',
  },
  it: {
    htmlTitle: 'Katrin Unterhofer — Istruttrice Certificata Rio Abierto',
    regionLabel: 'ALTO ADIGE',
    mixerBrandSub: 'RÍO ABIERTO · ALTO ADIGE',
    sideLabel: 'LATO A',
    ringArcTop: 'RÍO ABIERTO · KATRIN UNTERHOFER · BOLZANO · ALTO ADIGE',
    ringArcBottom: 'MOVIMENTO · MUSICA · RESPIRO · PRESENZA · VITALITÀ',
    playLabel: 'Avvia',
    pauseLabel: 'Pausa',
    soundLabel: 'Suono',
    rpmLabel: 'RPM',
    excerpt: 'estratto',
    copyEmail: 'Copia',
    copiedEmail: 'Copiata',
    writeEmail: 'Scrivi e-mail',
    languagesSpoken: 'DE · IT · EN',
    channelPrefix: 'CH',
    hintKeys: 'Scratcha il disco · Tasti 1–5 · Spazio',
    arrivalQuestion: 'Cosa porti con te oggi?',
    arrivalWords: ['stanchezza', 'agitazione', 'curiosità', 'gioia', 'calma'],
    arrivalReplies: [
      'Allora piano piano.',
      'Allora lasciala uscire.',
      'Allora vediamo cosa arriva.',
      'Allora falla ballare.',
      'Allora restiamo in ascolto.',
    ],
    circleClosed: 'Ogni voce ha il suo posto.',
    stillness: 'Silenzio · tre respiri',
  },
  en: {
    htmlTitle: 'Katrin Unterhofer — Certified Rio Abierto Trainer',
    regionLabel: 'SOUTH TYROL',
    mixerBrandSub: 'RÍO ABIERTO · SOUTH TYROL',
    sideLabel: 'SIDE A',
    ringArcTop: 'RÍO ABIERTO · KATRIN UNTERHOFER · BOLZANO · SOUTH TYROL',
    ringArcBottom: 'MOVEMENT · MUSIC · BREATH · PRESENCE · VITALITY',
    playLabel: 'Spin',
    pauseLabel: 'Pause',
    soundLabel: 'Sound',
    rpmLabel: 'RPM',
    excerpt: 'excerpt',
    copyEmail: 'Copy',
    copiedEmail: 'Copied',
    writeEmail: 'Send Email',
    languagesSpoken: 'DE · IT · EN',
    channelPrefix: 'CH',
    hintKeys: 'Scratch the record · Keys 1–5 · Space',
    arrivalQuestion: 'How do you arrive today?',
    arrivalWords: ['tired', 'restless', 'curious', 'happy', 'calm'],
    arrivalReplies: [
      'Then we go gently.',
      'Then let it run wild.',
      'Then see what comes.',
      'Then let it dance.',
      'Then we listen.',
    ],
    circleClosed: 'Every voice has its place.',
    stillness: 'Stillness · three breaths',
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
      locationLine: CONTACT_INFO.regionDe,
    },
    sessions: {
      navLabel: 'Kurse',
      choreographyName: 'Rhythmus',
      eyebrow: 'Gruppe & Workshops',
      heading: 'Bewegung im Kreis',
      body: '',
      items: [
        {
          title: 'Wöchentliche Gruppe',
          detail: 'Wir treffen uns jede Woche in Bozen',
        },
        {
          title: 'Schnupperstunde',
          detail: 'Neue Gesichter sind herzlich willkommen',
        },
        {
          title: 'Auf Anfrage',
          detail: 'Retreats, Workshops und Stunden',
        },
      ],
      ctaLabel: 'Schnuppern kommen',
      ctaTarget: 'contact',
    },
    contact: {
      navLabel: 'Kontakt',
      choreographyName: 'Begegnung',
      eyebrow: 'Anmeldung & Fragen',
      heading: 'In Kontakt kommen',
      body: 'Ob Schnupperstunde in Bozen, Retreat, Workshop oder Stunde: Ich freue mich über deine Nachricht.',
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
      locationLine: CONTACT_INFO.regionIt,
    },
    sessions: {
      navLabel: 'Incontri',
      choreographyName: 'Pulsazione',
      eyebrow: 'Gruppo & Laboratori',
      heading: 'Movimento in cerchio',
      body: '',
      items: [
        {
          title: 'Gruppo settimanale',
          detail: 'Ci incontriamo ogni settimana a Bolzano',
        },
        {
          title: 'Lezione di prova',
          detail: 'Volti nuovi sono sempre benvenuti',
        },
        {
          title: 'Su richiesta',
          detail: 'Ritiri, laboratori e lezioni',
        },
      ],
      ctaLabel: 'Vieni a provare',
      ctaTarget: 'contact',
    },
    contact: {
      navLabel: 'Contatti',
      choreographyName: 'Incontro',
      eyebrow: 'Iscrizioni & Info',
      heading: 'Contattami',
      body: 'Per una prova a Bolzano, un ritiro, un laboratorio o una lezione: scrivimi quando vuoi.',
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
      locationLine: CONTACT_INFO.regionEn,
    },
    sessions: {
      navLabel: 'Sessions',
      choreographyName: 'Pulse',
      eyebrow: 'Group & Workshops',
      heading: 'Moving in Circle',
      body: '',
      items: [
        {
          title: 'Weekly Group',
          detail: 'We meet every week in Bolzano',
        },
        {
          title: 'Trial Session',
          detail: 'New faces are always welcome',
        },
        {
          title: 'On Request',
          detail: 'Retreats, workshops and sessions',
        },
      ],
      ctaLabel: 'Come and try',
      ctaTarget: 'contact',
    },
    contact: {
      navLabel: 'Contact',
      choreographyName: 'Invitation',
      eyebrow: 'Booking & Inquiries',
      heading: 'Get in Touch',
      body: 'For a trial in Bolzano, a retreat, a workshop or a session: I would love to hear from you.',
      locationLine: CONTACT_INFO.regionEn,
    },
  },
};
