import type { SavedRadioStation } from './music-radio';

/** Favourites first, then most recently played, then name. */
export function sortSavedStations<T extends SavedRadioStation>(stations: T[]): T[] {
  return [...stations].sort((a, b) => {
    if (a.favourite !== b.favourite) return a.favourite ? -1 : 1;
    const aTime = a.lastPlayedAt ? new Date(a.lastPlayedAt).getTime() : 0;
    const bTime = b.lastPlayedAt ? new Date(b.lastPlayedAt).getTime() : 0;
    if (aTime !== bTime) return bTime - aTime;
    return a.name.localeCompare(b.name);
  });
}
