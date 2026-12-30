import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
export const SWITCHER_FAVOURITES_KEY = 'dockflow.switcherFavourites.v1';

/** Favourite panel ids for the MRU switcher, persisted per browser
 * profile like palette frecency; storage failure reads as empty. */
export function loadSwitcherFavourites(): string[] {
  try {
    const raw = readScopedMirror(SWITCHER_FAVOURITES_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === 'string')
      : [];
  } catch (error) {
    reportCaughtError('load switcher favourites', error);
    return [];
  }
}
