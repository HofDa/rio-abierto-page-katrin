import about from '../assets/records/about.json' with { type: 'json' };
import contact from '../assets/records/contact.json' with { type: 'json' };
import home from '../assets/records/home.json' with { type: 'json' };
import method from '../assets/records/method.json' with { type: 'json' };
import sessions from '../assets/records/sessions.json' with { type: 'json' };
import type { TrackId } from './data/content';
import { Cut } from './record.ts';

export interface Credit {
  title: string;
  artist: string;
  source: string;
  licence: string;
  licenceUrl: string;
  meter: number;
}

/** One recording for each page, all from different corners of the world. */
export const RECORDS: Record<TrackId, Cut> = {
  home: new Cut(home),
  method: new Cut(method),
  about: new Cut(about),
  sessions: new Cut(sessions),
  contact: new Cut(contact),
};

export const CREDITS: Record<TrackId, Credit> = Object.fromEntries(
  (Object.keys(RECORDS) as TrackId[]).map((id) => {
    const { title, artist, source, licence, licenceUrl, meter } = RECORDS[id].score;
    return [id, { title, artist, source, licence, licenceUrl, meter }];
  }),
) as Record<TrackId, Credit>;

export function getRecord(track: TrackId): Cut {
  return RECORDS[track];
}

export function hasRecord(_track: TrackId): boolean {
  return true;
}

export function ensureRecord(track: TrackId): Promise<Cut> {
  return Promise.resolve(RECORDS[track]);
}
