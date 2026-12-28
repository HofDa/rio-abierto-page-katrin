import about from '../assets/records/about.json' with { type: 'json' };
import contact from '../assets/records/contact.json' with { type: 'json' };
import home from '../assets/records/home.json' with { type: 'json' };
import method from '../assets/records/method.json' with { type: 'json' };
import psytrance from '../assets/records/psytrance.json' with { type: 'json' };
import rock from '../assets/records/rock.json' with { type: 'json' };
import sessions from '../assets/records/sessions.json' with { type: 'json' };
import tek from '../assets/records/tek.json' with { type: 'json' };
import type { RecordId, TrackId } from './data/content';
import { Cut } from './record.ts';

export interface Credit {
  title: string;
  artist: string;
  source: string;
  licence: string;
  licenceUrl: string;
  meter: number;
}

/** One recording for each page, all from different corners of the world, and those for side B. */
export const RECORDS: Record<RecordId, Cut> = {
  home: new Cut(home),
  method: new Cut(method),
  about: new Cut(about),
  sessions: new Cut(sessions),
  contact: new Cut(contact),
  tek: new Cut(tek),
  psytrance: new Cut(psytrance),
  rock: new Cut(rock),
};

/** Fetched behind the first record. The others are only loaded when somebody puts them on. */
export const PAGE_RECORDS: TrackId[] = ['home', 'method', 'about', 'sessions', 'contact'];

export const CREDITS: Record<RecordId, Credit> = Object.fromEntries(
  (Object.keys(RECORDS) as RecordId[]).map((id) => {
    const { title, artist, source, licence, licenceUrl, meter } = RECORDS[id].score;
    return [id, { title, artist, source, licence, licenceUrl, meter }];
  }),
) as Record<RecordId, Credit>;

export function getRecord(track: RecordId): Cut {
  return RECORDS[track];
}

export function hasRecord(_track: RecordId): boolean {
  return true;
}

export function ensureRecord(track: RecordId): Promise<Cut> {
  return Promise.resolve(RECORDS[track]);
}
