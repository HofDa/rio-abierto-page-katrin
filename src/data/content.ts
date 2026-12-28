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
  heading: string;
  /** A line in larger type before the text. */
  lead?: string;
  body: string;
  items?: SessionItem[];
  ctaLabel?: string;
  ctaTarget?: TrackId;
}

export interface UiStrings {
  htmlTitle: string;
  mixerBrandSub: string;
  playLabel: string;
  pauseLabel: string;
  soundLabel: string;
  /** The recordings are cut to length, which their licences ask us to say. */
  excerpt: string;
  copyEmail: string;
  copiedEmail: string;
  writeEmail: string;
  hintKeys: string;
  arrivalQuestion: string;
  /** Tired, restless, curious, happy and calm, in the order of FEELINGS. */
  arrivalWords: string[];
  arrivalReplies: string[];
  arrivalInvitations: string[];
  arrivalHint: string;
  arrivalContext: string;
  arrivalSkip: string;
  arrivalAbout: string;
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
};

export const TRACKS: TrackMeta[] = [
  {
    id: 'home',
    number: '01',
    choreography: 'apertura',
    tonearmDeg: 23.7,
    accentHex: '#ff5d3a',
    glowHex: '#ff964f',
  },
  {
    id: 'method',
    number: '02',
    choreography: 'corrente',
    tonearmDeg: 25.7,
    accentHex: '#f59f1d',
    glowHex: '#ffbe47',
  },
  {
    id: 'about',
    number: '03',
    choreography: 'raccolta',
    tonearmDeg: 27.9,
    accentHex: '#e6426d',
    glowHex: '#ff8298',
  },
  {
    id: 'sessions',
    number: '04',
    choreography: 'pulsazione',
    tonearmDeg: 30.7,
    accentHex: '#1fa37c',
    glowHex: '#f5b041',
  },
  {
    id: 'contact',
    number: '05',
    choreography: 'incontro',
    tonearmDeg: 34.3,
    accentHex: '#f06c2e',
    glowHex: '#ff9e57',
  },
];

export const UI_STRINGS: Record<Lang, UiStrings> = {
  de: {
    htmlTitle: 'Katrin Unterhofer — Zertifizierte Rio Abierto Trainerin',
    mixerBrandSub: 'RÍO ABIERTO · SÜDTIROL',
    playLabel: 'Drehen',
    pauseLabel: 'Pause',
    soundLabel: 'Klang',
    excerpt: 'Ausschnitt',
    copyEmail: 'Kopieren',
    copiedEmail: 'Kopiert',
    writeEmail: 'E-Mail schreiben',
    hintKeys: 'Dreh die Platte mit der Hand',
    arrivalQuestion: 'Wie fühlst du dich heute?',
    arrivalWords: ['müde', 'unruhig', 'neugierig', 'froh', 'ruhig'],
    arrivalReplies: [
      'Dann ganz sanft.',
      'Dann darf es wild sein.',
      'Dann schau, was kommt.',
      'Dann lass es tanzen.',
      'Dann hören wir hin.',
    ],
    arrivalInvitations: [
      'Lass dich von der Musik tragen. Mehr braucht es gerade nicht.',
      'Was in dir drängt, will sich bewegen. Gib ihm Musik und Raum.',
      'Ein Kreis, Musik und neue Gesichter: Am schönsten entdeckst du es selbst.',
      'Freude wird größer, wenn man sie teilt. Im Kreis ist Platz für deine.',
      'Aus der Ruhe kommt die schönste Bewegung. Bring sie mit in den Kreis.',
    ],
    arrivalHint: 'Berühre dein Gefühl. Der Fluss antwortet dir.',
    arrivalContext: 'Río Abierto mit Katrin Unterhofer. Jede Woche in Bozen.',
    arrivalSkip: 'Erst umschauen',
    arrivalAbout: 'Was ist Río Abierto?',
    circleClosed: 'Jede Stimme hat ihren Platz.',
    stillness: 'Stille · drei Atemzüge',
  },
  it: {
    htmlTitle: 'Katrin Unterhofer — Istruttrice Certificata Rio Abierto',
    mixerBrandSub: 'RÍO ABIERTO · ALTO ADIGE',
    playLabel: 'Avvia',
    pauseLabel: 'Pausa',
    soundLabel: 'Suono',
    excerpt: 'estratto',
    copyEmail: 'Copia',
    copiedEmail: 'Copiata',
    writeEmail: 'Scrivi e-mail',
    hintKeys: 'Gira il disco con la mano',
    arrivalQuestion: 'Cosa senti oggi?',
    arrivalWords: ['stanchezza', 'agitazione', 'curiosità', 'gioia', 'calma'],
    arrivalReplies: [
      'Allora piano piano.',
      'Allora lasciala uscire.',
      'Allora vediamo cosa arriva.',
      'Allora falla ballare.',
      'Allora restiamo in ascolto.',
    ],
    arrivalInvitations: [
      'Lasciati portare dalla musica. Per ora non serve altro.',
      'Quello che spinge dentro vuole muoversi. Dagli musica e spazio.',
      'Un cerchio, musica e volti nuovi: il modo più bello per scoprirlo è venire.',
      'La gioia cresce quando la si condivide. Nel cerchio c’è posto per la tua.',
      'Dalla calma nasce il movimento più bello. Portala con te nel cerchio.',
    ],
    arrivalHint: 'Tocca quello che senti. Il fiume ti risponde.',
    arrivalContext: 'Río Abierto con Katrin Unterhofer. Ogni settimana a Bolzano.',
    arrivalSkip: 'Dai un’occhiata',
    arrivalAbout: 'Cos’è Río Abierto?',
    circleClosed: 'Ogni voce ha il suo posto.',
    stillness: 'Silenzio · tre respiri',
  },
  en: {
    htmlTitle: 'Katrin Unterhofer — Certified Rio Abierto Trainer',
    mixerBrandSub: 'RÍO ABIERTO · SOUTH TYROL',
    playLabel: 'Spin',
    pauseLabel: 'Pause',
    soundLabel: 'Sound',
    excerpt: 'excerpt',
    copyEmail: 'Copy',
    copiedEmail: 'Copied',
    writeEmail: 'Send Email',
    hintKeys: 'Turn the record by hand',
    arrivalQuestion: 'How do you feel today?',
    arrivalWords: ['tired', 'restless', 'curious', 'happy', 'calm'],
    arrivalReplies: [
      'Then we go gently.',
      'Then let it run wild.',
      'Then see what comes.',
      'Then let it dance.',
      'Then we listen.',
    ],
    arrivalInvitations: [
      'Let the music carry you. Nothing more is needed right now.',
      'Whatever is pushing inside you wants to move. Give it music and room.',
      'A circle, music and new faces: the best way to find out is to come.',
      'Joy grows when it is shared. There is room for yours in the circle.',
      'The most beautiful movement begins in stillness. Bring yours to the circle.',
    ],
    arrivalHint: 'Touch your feeling. The river answers you.',
    arrivalContext: 'Río Abierto with Katrin Unterhofer. Every week in Bolzano.',
    arrivalSkip: 'Look around first',
    arrivalAbout: 'What is Río Abierto?',
    circleClosed: 'Every voice has its place.',
    stillness: 'Stillness · three breaths',
  },
};

export const CONTENT: Record<Lang, Record<TrackId, TrackContent>> = {
  de: {
    home: {
      navLabel: 'Start',
      heading: 'Katrin Unterhofer',
      lead: 'Zertifizierte Rio Abierto Trainerin in Bozen',
      body: 'Bewegung, Musik und bewusste Präsenz: ein lebendiger Raum im Kreis, um neue Kraft, Leichtigkeit und den eigenen Fluss zu spüren.',
      ctaLabel: 'Angebote entdecken',
      ctaTarget: 'sessions',
    },
    method: {
      navLabel: 'Methode',
      heading: 'Río Abierto',
      lead: '„Offener Fluss“',
      body: 'Ein Bewegungssystem von María Adela Palcos, seit 1966 in Buenos Aires. Bewegung im Kreis, ausgewählte Musik, Atem, Stimme und Entspannung lösen Blockaden und wecken Lebensfreude.',
    },
    about: {
      navLabel: 'Katrin',
      heading: 'Über mich',
      body: 'Als zertifizierte Rio-Abierto-Trainerin begleite ich Gruppen in Südtirol dabei, Verspannungen abzulegen, den eigenen Rhythmus neu zu entdecken und im Körper anzukommen.',
    },
    sessions: {
      navLabel: 'Kurse',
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
      heading: 'In Kontakt kommen',
      body: 'Ob Schnupperstunde in Bozen, Retreat, Workshop oder Stunde: Ich freue mich über deine Nachricht.',
    },
  },
  it: {
    home: {
      navLabel: 'Inizio',
      heading: 'Katrin Unterhofer',
      lead: 'Istruttrice certificata Rio Abierto a Bolzano',
      body: 'Movimento, musica e presenza consapevole: uno spazio vivo in cerchio per ritrovare energia, leggerezza e il proprio flusso naturale.',
      ctaLabel: 'Scopri gli incontri',
      ctaTarget: 'sessions',
    },
    method: {
      navLabel: 'Metodo',
      heading: 'Río Abierto',
      lead: '«Fiume Aperto»',
      body: 'Un sistema di movimento di María Adela Palcos, dal 1966 a Buenos Aires. Movimento in cerchio, musica scelta con cura, respiro, voce e rilassamento sciolgono tensioni e risvegliano vitalità.',
    },
    about: {
      navLabel: 'Katrin',
      heading: 'Chi sono',
      body: 'Come istruttrice certificata Rio Abierto, accompagno gruppi in Alto Adige a lasciare andare le tensioni, riscoprire il proprio ritmo e abitare il corpo con gioia.',
    },
    sessions: {
      navLabel: 'Incontri',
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
      heading: 'Contattami',
      body: 'Per una prova a Bolzano, un ritiro, un laboratorio o una lezione: scrivimi quando vuoi.',
    },
  },
  en: {
    home: {
      navLabel: 'Home',
      heading: 'Katrin Unterhofer',
      lead: 'Certified Rio Abierto trainer in Bolzano',
      body: 'Movement, music, and mindful presence: a living circle space to restore vitality, ease, and your own natural flow.',
      ctaLabel: 'Explore sessions',
      ctaTarget: 'sessions',
    },
    method: {
      navLabel: 'Method',
      heading: 'Río Abierto',
      lead: '“Open River”',
      body: 'A movement system by María Adela Palcos, in Buenos Aires since 1966. Moving in a circle, chosen music, breath, voice and relaxation release tension and awaken joy.',
    },
    about: {
      navLabel: 'Katrin',
      heading: 'About Me',
      body: 'As a certified Rio Abierto trainer in South Tyrol, I guide groups to let go of muscular tension, rediscover their natural rhythm, and feel at home in their body.',
    },
    sessions: {
      navLabel: 'Sessions',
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
      heading: 'Get in Touch',
      body: 'For a trial in Bolzano, a retreat, a workshop or a session: I would love to hear from you.',
    },
  },
};
