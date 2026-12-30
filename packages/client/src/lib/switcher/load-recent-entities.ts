import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { parseRecentEntities } from './parse-recent-entities';
import type { RecentEntity } from './recent-entity-key';

export const RECENT_ENTITIES_KEY = 'dockflow.switcherRecents.v1';

/** Closed-entity recents for the MRU switcher, persisted per browser
 * profile like switcher favourites; storage failure reads as empty. */
export function loadRecentEntities(): RecentEntity[] {
  try {
    const raw = readScopedMirror(RECENT_ENTITIES_KEY);
    return parseRecentEntities(raw ? (JSON.parse(raw) as unknown) : []);
  } catch (error) {
    reportCaughtError('load switcher recents', error);
    return [];
  }
}
