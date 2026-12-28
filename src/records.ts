import about from '../assets/records/about.json' with { type: 'json' };
import contact from '../assets/records/contact.json' with { type: 'json' };
import home from '../assets/records/home.json' with { type: 'json' };
import method from '../assets/records/method.json' with { type: 'json' };
import sessions from '../assets/records/sessions.json' with { type: 'json' };
import type { TrackId } from './data/content';
import { Cut } from './record.ts';

/** One recording for each page, all from different corners of the world. */
export const RECORDS: Record<TrackId, Cut> = {
  home: new Cut(home),
  method: new Cut(method),
  about: new Cut(about),
  sessions: new Cut(sessions),
  contact: new Cut(contact),
};
