export type Lang = 'de' | 'it' | 'en';

export type TrackId = 'home' | 'method' | 'about' | 'sessions' | 'contact';

/** Every page has a record of its own. Three more wait in the crate on side B. */
export type RecordId = TrackId | 'tek' | 'psytrance' | 'rock';

export type ChoreographyId =
  | 'apertura'
  | 'corrente'
  | 'raccolta'
  | 'pulsazione'
  | 'incontro'
  | 'scossa'
  | 'vortice'
  | 'scintille';

/** One thought at a time. The cards of a page follow each other on the label of the record. */
export interface Card {
  title?: string;
  /** A sentence in large type. */
  lead?: string;
  /** Somebody says these words, so they are set in italics. */
  spoken?: true;
  /** Katrin's photo fills the card. */
  photo?: true;
  text?: string;
  go?: { label: string; to: TrackId };
  /** The ways to reach Katrin. */
  contact?: 'write' | 'first';
}

export interface TrackContent {
  navLabel: string;
  cards: Card[];
}

export interface UiStrings {
  htmlTitle: string;
  metaDescription: string;
  mixerBrandSub: string;
  playLabel: string;
  pauseLabel: string;
  soundLabel: string;
  /** The recordings are cut to length, which their licences ask us to say. */
  excerpt: string;
  firstSession: string;
  instagramLink: string;
  hintKeys: string;
  hintRiver: string;
  arrivalQuestion: string;
  /** Tired, restless, curious, happy and calm, in the order of FEELINGS. */
  arrivalWords: string[];
  arrivalReplies: string[];
  arrivalInvitations: string[];
  arrivalHint: string;
  arrivalSkip: string;
  arrivalAbout: string;
  arrivalMore: string;
  previous: string;
  next: string;
  comeAndTry: string;
  legal: string;
  circleClosed: string;
  stillness: string;
  /** The hidden side of the record, and the hint for those who like to scratch. */
  sideA: string;
  sideB: string;
  sideHint: string;
  filterLow: string;
  filterHigh: string;
  filterOpen: string;
  phaserSlow: string;
  phaserFast: string;
  phaserOff: string;
  pitchLabel: string;
  bankLabel: string;
  cueLabel: string;
  resetMix: string;
  previousRecord: string;
  nextRecord: string;
  checkIn: string;
  shortcutsLabel: string;
  shortcuts: string;
}

/** What a record brings along: the character of its river, and its colours. */
export interface RecordMeta {
  id: RecordId;
  /** What kind of music it is, in a word that all three languages share. */
  style: string;
  choreography: ChoreographyId;
  /** Tonearm landing angle in degrees for this record */
  tonearmDeg: number;
  /** Distinct vibrant warm LED & vinyl accent tint */
  accentHex: string;
  /** Secondary warm ambient aura tint for the plinth glow */
  glowHex: string;
}

export interface TrackMeta extends RecordMeta {
  id: TrackId;
  number: string;
}

export const CONTACT_INFO = {
  name: 'Katrin Unterhofer',
  // Leave blank until Katrin has confirmed her public email address.
  email: '',
  instagram: 'unterhoferkatrin',
  /** Street, postcode and town. The legal page needs both the address and email. */
  address: '',
  /** Partita IVA, if there is one. */
  vatNumber: '',
};

/** What somebody from the group says. It gets a card of its own on the page. */
export interface Voice {
  page: 'sessions' | 'about';
  name: string;
  words: Record<Lang, string>;
}

/** Only real sentences, and only with the permission of those who said them. */
export const VOICES: Voice[] = [];

export const TRACKS: TrackMeta[] = [
  {
    id: 'home',
    number: '01',
    style: 'Bossa nova',
    choreography: 'apertura',
    tonearmDeg: 23.2,
    accentHex: '#ff5d3a',
    glowHex: '#ff964f',
  },
  {
    id: 'method',
    number: '02',
    style: 'Jazz',
    choreography: 'corrente',
    tonearmDeg: 24.0,
    accentHex: '#f59f1d',
    glowHex: '#ffbe47',
  },
  {
    id: 'about',
    number: '03',
    style: 'Piano',
    choreography: 'raccolta',
    tonearmDeg: 24.8,
    accentHex: '#e6426d',
    glowHex: '#ff8298',
  },
  {
    id: 'sessions',
    number: '04',
    style: 'Afro',
    choreography: 'pulsazione',
    tonearmDeg: 25.7,
    accentHex: '#1fa37c',
    glowHex: '#f5b041',
  },
  {
    id: 'contact',
    number: '05',
    style: 'Klezmer',
    choreography: 'incontro',
    tonearmDeg: 26.6,
    accentHex: '#f06c2e',
    glowHex: '#ff9e57',
  },
];

const [HOME, METHOD, ABOUT, SESSIONS, CONTACT] = TRACKS;

/** All records in the order of the crate. The loud ones stand between the records of the pages. */
export const CRATE: RecordMeta[] = [
  HOME,
  { id: 'tek', style: 'Tek', choreography: 'scossa', tonearmDeg: 23.6, accentHex: '#b7e23a', glowHex: '#ffd23f' },
  METHOD,
  { id: 'psytrance', style: 'Psytrance', choreography: 'vortice', tonearmDeg: 24.4, accentHex: '#c04dff', glowHex: '#ff5fb0' },
  ABOUT,
  { id: 'rock', style: 'Rock', choreography: 'scintille', tonearmDeg: 25.2, accentHex: '#ff3d2e', glowHex: '#ff8a2b' },
  SESSIONS,
  CONTACT,
];

export const UI_STRINGS: Record<Lang, UiStrings> = {
  de: {
    htmlTitle: 'Río Abierto in Bozen – Bewegung mit Katrin Unterhofer',
    metaDescription: 'Jede Woche in Bozen, Südtirol. Entdecke Río Abierto mit Katrin Unterhofer, zertifizierter Trainerin für Bewegung im Kreis. Frag nach dem nächsten Termin.',
    mixerBrandSub: 'RÍO ABIERTO · BOZEN',
    playLabel: 'Drehen',
    pauseLabel: 'Pause',
    soundLabel: 'Klang',
    excerpt: 'Ausschnitt',
    firstSession: 'Erste Stunde',
    instagramLink: 'Auf Instagram fragen',
    hintKeys: 'Dreh die Platte mit der Hand',
    hintRiver: 'Berühre das Wasser · spiel den Kreis',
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
      'Lass dich von der Musik tragen.',
      'Was in dir drängt, will sich bewegen.',
      'Am schönsten entdeckst du es selbst.',
      'Freude wird größer, wenn man sie teilt.',
      'Aus der Ruhe kommt die schönste Bewegung.',
    ],
    arrivalHint: 'Berühre dein Gefühl.',
    arrivalSkip: 'Erst umschauen',
    arrivalAbout: 'Was ist Río Abierto?',
    arrivalMore: 'Mehr erfahren',
    previous: 'Zurück',
    next: 'Weiter',
    comeAndTry: 'Dabei sein',
    legal: 'Rechtliches',
    circleClosed: 'Jede Stimme hat ihren Platz.',
    stillness: 'Stille · drei Atemzüge',
    sideA: 'Seite A',
    sideB: 'B-Seite mit Mischpult',
    sideHint: 'Psst! Drück den Messingknopf am Tonarm.',
    filterLow: 'Tiefen',
    filterHigh: 'Höhen',
    filterOpen: 'offen',
    phaserSlow: 'Tief',
    phaserFast: 'Jet',
    phaserOff: 'aus',
    pitchLabel: 'Tempo',
    bankLabel: 'Effekt-Bank',
    cueLabel: 'Cue-Punkt',
    resetMix: 'Mix zurücksetzen',
    previousRecord: 'Vorige Platte',
    nextRecord: 'Nächste Platte',
    checkIn: 'Wie fühlst du dich?',
    shortcutsLabel: 'Tastenkürzel',
    shortcuts: '1–5 Seiten · ← → Karten, auf der B-Seite Platten · Leertaste Pause · M Klang · B Mischpult · L Sprache',
  },
  it: {
    htmlTitle: 'Río Abierto a Bolzano – Movimento con Katrin Unterhofer',
    metaDescription: 'Un incontro di Río Abierto ogni settimana a Bolzano, in Alto Adige. Scopri il movimento in cerchio con Katrin Unterhofer e chiedi la prossima data.',
    mixerBrandSub: 'RÍO ABIERTO · BOLZANO',
    playLabel: 'Avvia',
    pauseLabel: 'Pausa',
    soundLabel: 'Suono',
    excerpt: 'estratto',
    firstSession: 'Primo incontro',
    instagramLink: 'Chiedi su Instagram',
    hintKeys: 'Gira il disco con la mano',
    hintRiver: 'Tocca l’acqua · suona il cerchio',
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
      'Lasciati portare dalla musica.',
      'Quello che spinge dentro vuole muoversi.',
      'Il modo più bello per scoprirlo è venire.',
      'La gioia cresce quando la si condivide.',
      'Dalla calma nasce il movimento più bello.',
    ],
    arrivalHint: 'Tocca quello che senti.',
    arrivalSkip: 'Dai un’occhiata',
    arrivalAbout: 'Cos’è Río Abierto?',
    arrivalMore: 'Scopri di più',
    previous: 'Indietro',
    next: 'Avanti',
    comeAndTry: 'Vieni a provare',
    legal: 'Note legali',
    circleClosed: 'Ogni voce ha il suo posto.',
    stillness: 'Silenzio · tre respiri',
    sideA: 'Lato A',
    sideB: 'Lato B con mixer',
    sideHint: 'Psst! Premi il perno d’ottone del braccio.',
    filterLow: 'Bassi',
    filterHigh: 'Alti',
    filterOpen: 'aperto',
    phaserSlow: 'Lento',
    phaserFast: 'Jet',
    phaserOff: 'spento',
    pitchLabel: 'Tempo',
    bankLabel: 'Banco effetti',
    cueLabel: 'Punto cue',
    resetMix: 'Azzera mix',
    previousRecord: 'Disco precedente',
    nextRecord: 'Disco successivo',
    checkIn: 'Cosa senti oggi?',
    shortcutsLabel: 'Scorciatoie',
    shortcuts: '1–5 pagine · ← → schede, sul lato B dischi · Spazio pausa · M suono · B mixer · L lingua',
  },
  en: {
    htmlTitle: 'Río Abierto in Bolzano – Movement with Katrin Unterhofer',
    metaDescription: 'Join a weekly Río Abierto movement group in Bolzano, South Tyrol, with certified trainer Katrin Unterhofer. Find out what to expect and ask about the next session.',
    mixerBrandSub: 'RÍO ABIERTO · BOLZANO',
    playLabel: 'Spin',
    pauseLabel: 'Pause',
    soundLabel: 'Sound',
    excerpt: 'excerpt',
    firstSession: 'First session',
    instagramLink: 'Ask on Instagram',
    hintKeys: 'Turn the record by hand',
    hintRiver: 'Touch the water · play the circle',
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
      'Let the music carry you.',
      'What pushes inside you wants to move.',
      'The best way to find out is to come.',
      'Joy grows when it is shared.',
      'The finest movement begins in stillness.',
    ],
    arrivalHint: 'Touch your feeling.',
    arrivalSkip: 'Look around first',
    arrivalAbout: 'What is Río Abierto?',
    arrivalMore: 'Find out more',
    previous: 'Back',
    next: 'Next',
    comeAndTry: 'Come and try',
    legal: 'Legal',
    circleClosed: 'Every voice has its place.',
    stillness: 'Stillness · three breaths',
    sideA: 'Side A',
    sideB: 'Side B with a mixer',
    sideHint: 'Psst! Press the brass knob of the tonearm.',
    filterLow: 'Lows',
    filterHigh: 'Highs',
    filterOpen: 'open',
    phaserSlow: 'Deep',
    phaserFast: 'Jet',
    phaserOff: 'off',
    pitchLabel: 'Pitch',
    bankLabel: 'FX bank',
    cueLabel: 'Hot cue',
    resetMix: 'Reset mix',
    previousRecord: 'Previous record',
    nextRecord: 'Next record',
    checkIn: 'How do you feel?',
    shortcutsLabel: 'Keyboard shortcuts',
    shortcuts: '1–5 pages · ← → cards, on side B records · Space pause · M sound · B mixer · L language',
  },
};

export const CONTENT: Record<Lang, Record<TrackId, TrackContent>> = {
  de: {
    home: {
      navLabel: 'Start',
      cards: [
        { title: 'Katrin Unterhofer', text: 'Zertifizierte Río Abierto Trainerin in Bozen' },
        { lead: 'Bewegung, Musik und bewusste Präsenz in einem lebendigen Kreis.' },
        {
          lead: 'Spüre neue Kraft und deinen eigenen Fluss.',
          go: { label: 'Zu den Kursen', to: 'sessions' },
        },
      ],
    },
    method: {
      navLabel: 'Methode',
      cards: [
        { title: 'Río Abierto', text: '„Offener Fluss“' },
        { lead: 'Bewegungssystem von María Adela Palcos, seit 1966 in Buenos Aires.' },
        { lead: 'Bewegung im Kreis, ausgewählte Musik, Atem, Stimme und Entspannung.' },
        { lead: 'Das löst Blockaden und weckt Lebensfreude.', go: { label: 'Zu den Kursen', to: 'sessions' } },
      ],
    },
    about: {
      navLabel: 'Katrin',
      cards: [
        { title: 'Über mich', text: 'Ich begleite Gruppen in Südtirol.' },
        { lead: 'Verspannungen ablegen und den eigenen Rhythmus neu entdecken.' },
        { lead: 'Im eigenen Körper ankommen.', go: { label: 'Dabei sein', to: 'contact' } },
      ],
    },
    sessions: {
      navLabel: 'Kurse',
      cards: [
        { title: 'Jede Woche', text: 'Unsere Gruppe trifft sich in Bozen.', contact: 'first' },
        {
          title: 'Zum Kennenlernen',
          text: 'Neue Gesichter sind herzlich willkommen.',
          go: { label: 'Dabei sein', to: 'contact' },
        },
        { title: 'Auf Anfrage', text: 'Retreats, Workshops und Stunden', go: { label: 'Anfragen', to: 'contact' } },
      ],
    },
    contact: {
      navLabel: 'Kontakt',
      cards: [
        { title: 'Schreib mir', contact: 'write' },
        { lead: 'Wann ist der nächste Termin?', contact: 'first' },
      ],
    },
  },
  it: {
    home: {
      navLabel: 'Inizio',
      cards: [
        { title: 'Katrin Unterhofer', text: 'Istruttrice certificata Río Abierto a Bolzano' },
        { lead: 'Movimento, musica e presenza consapevole in un cerchio vivo.' },
        {
          lead: 'Ritrova energia e il tuo flusso naturale.',
          go: { label: 'Gli incontri', to: 'sessions' },
        },
      ],
    },
    method: {
      navLabel: 'Metodo',
      cards: [
        { title: 'Río Abierto', text: '«Fiume Aperto»' },
        { lead: 'Un sistema di movimento di María Adela Palcos, dal 1966 a Buenos Aires.' },
        { lead: 'Movimento in cerchio, musica scelta, respiro, voce e rilassamento.' },
        { lead: 'Scioglie tensioni e risveglia vitalità.', go: { label: 'Gli incontri', to: 'sessions' } },
      ],
    },
    about: {
      navLabel: 'Katrin',
      cards: [
        { title: 'Chi sono', text: 'Accompagno gruppi in Alto Adige.' },
        { lead: 'Lasciare andare le tensioni e riscoprire il proprio ritmo.' },
        { lead: 'Abitare il corpo con gioia.', go: { label: 'Vieni a provare', to: 'contact' } },
      ],
    },
    sessions: {
      navLabel: 'Incontri',
      cards: [
        { title: 'Ogni settimana', text: 'Il nostro gruppo si incontra a Bolzano.', contact: 'first' },
        {
          title: 'Una prova',
          text: 'Volti nuovi sono sempre benvenuti.',
          go: { label: 'Vieni a provare', to: 'contact' },
        },
        { title: 'Su richiesta', text: 'Ritiri, laboratori e lezioni', go: { label: 'Chiedi pure', to: 'contact' } },
      ],
    },
    contact: {
      navLabel: 'Contatti',
      cards: [
        { title: 'Scrivimi', contact: 'write' },
        { lead: 'Quando ci vediamo?', contact: 'first' },
      ],
    },
  },
  en: {
    home: {
      navLabel: 'Home',
      cards: [
        { title: 'Katrin Unterhofer', text: 'Certified Río Abierto trainer in Bolzano' },
        { lead: 'Movement, music and mindful presence in a living circle.' },
        {
          lead: 'Find new vitality and your own natural flow.',
          go: { label: 'See sessions', to: 'sessions' },
        },
      ],
    },
    method: {
      navLabel: 'Method',
      cards: [
        { title: 'Río Abierto', text: '“Open River”' },
        { lead: 'A movement system by María Adela Palcos, in Buenos Aires since 1966.' },
        { lead: 'Moving in a circle, chosen music, breath, voice and relaxation.' },
        { lead: 'It releases tension and awakens joy.', go: { label: 'See sessions', to: 'sessions' } },
      ],
    },
    about: {
      navLabel: 'Katrin',
      cards: [
        { title: 'About me', text: 'I guide groups in South Tyrol.' },
        { lead: 'Let go of tension and rediscover your natural rhythm.' },
        { lead: 'Feel at home in your body.', go: { label: 'Come and try', to: 'contact' } },
      ],
    },
    sessions: {
      navLabel: 'Sessions',
      cards: [
        { title: 'Every week', text: 'Our group meets in Bolzano.', contact: 'first' },
        { title: 'A first try', text: 'New faces are always welcome.', go: { label: 'Come and try', to: 'contact' } },
        { title: 'On request', text: 'Retreats, workshops and sessions', go: { label: 'Ask me', to: 'contact' } },
      ],
    },
    contact: {
      navLabel: 'Contact',
      cards: [
        { title: 'Write to me', contact: 'write' },
        { lead: 'When is the next session?', contact: 'first' },
      ],
    },
  },
};

const PHOTO_TITLE: Record<Lang, string> = { de: 'Ich bin Katrin', it: 'Sono Katrin', en: 'I’m Katrin' };
const QUOTES: Record<Lang, [open: string, close: string]> = { de: ['„', '“'], it: ['«', '»'], en: ['“', '”'] };

/** The cards of a page. The photo opens Katrin's page, and the voices of the group follow the first card. */
export function cardsOfPage(lang: Lang, page: TrackId, photo: boolean, voices = VOICES): Card[] {
  const cards = [...CONTENT[lang][page].cards], [open, close] = QUOTES[lang];
  if (photo && page === 'about') cards.unshift({ photo: true, title: PHOTO_TITLE[lang] });
  cards.splice(1, 0, ...voices.filter((voice) => voice.page === page)
    .map(({ name, words }): Card => ({ lead: open + words[lang] + close, text: `— ${name}`, spoken: true })));
  return cards;
}
