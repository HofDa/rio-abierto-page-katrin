import home from '../assets/records/home.json' with { type: 'json' };
import type { TrackId } from './data/content';
import { Cut, type Score } from './record.ts';

export interface Credit {
  title: string;
  artist: string;
  source: string;
  licence: string;
  licenceUrl: string;
  meter: number;
}

/** Lightweight track metadata kept in the initial bundle so credits and beat lamps render instantly. */
export const CREDITS: Record<TrackId, Credit> = {
  home: {
    title: 'BossaBossa',
    artist: 'Kevin MacLeod',
    source: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1600055',
    licence: 'CC BY 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
    meter: 2,
  },
  method: {
    title: 'Olvidando (Per a T. C.)',
    artist: 'Leandro Perpiñán Quartet',
    source: 'https://www.jamendo.com/track/922539/olvidando-per-a-t-c',
    licence: 'CC BY 3.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/3.0/',
    meter: 4,
  },
  about: {
    title: 'Aria, Goldberg-Variationen',
    artist: 'Kimiko Ishizaka',
    source: 'https://commons.wikimedia.org/wiki/File:Kimiko_Ishizaka_-_01_-_Aria.ogg',
    licence: 'CC0',
    licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    meter: 6,
  },
  sessions: {
    title: 'West in Africa',
    artist: 'John Bartmann',
    source: 'https://freemusicarchive.org/music/John_Bartmann/Public_Domain_Soundtrack_Music_Album_One/west-in-africa/',
    licence: 'CC0',
    licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    meter: 4,
  },
  contact: {
    title: 'Lachaim',
    artist: 'Kevin MacLeod',
    source: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100412',
    licence: 'CC BY 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
    meter: 4,
  },
};

const homeCut = new Cut(home);
const loaded: Partial<Record<TrackId, Cut>> = { home: homeCut };
const pending = new Map<TrackId, Promise<Cut>>();

const LOADERS: Record<Exclude<TrackId, 'home'>, () => Promise<{ default: Score }>> = {
  method: () => import('../assets/records/method.json'),
  about: () => import('../assets/records/about.json'),
  sessions: () => import('../assets/records/sessions.json'),
  contact: () => import('../assets/records/contact.json'),
};

export const RECORDS: Record<TrackId, Cut> = new Proxy(loaded as Record<TrackId, Cut>, {
  get(target, prop: string) {
    return target[prop as TrackId] ?? homeCut;
  },
});

export function getRecord(track: TrackId): Cut {
  return loaded[track] ?? homeCut;
}

export function hasRecord(track: TrackId): boolean {
  return loaded[track] !== undefined;
}

/** Load a track's score JSON on demand so only the opening score ships in the initial bundle. */
export function ensureRecord(track: TrackId): Promise<Cut> {
  const ready = loaded[track];
  if (ready) return Promise.resolve(ready);
  const existing = pending.get(track);
  if (existing) return existing;
  const loader = LOADERS[track as Exclude<TrackId, 'home'>];
  const promise = loader().then(({ default: score }) => {
    const cut = new Cut(score);
    loaded[track] = cut;
    return cut;
  });
  pending.set(track, promise);
  return promise;
}
