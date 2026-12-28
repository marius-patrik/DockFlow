import type { WhatsNewEntry } from './whats-new';

/** localStorage key holding the newest what's-new date the user saw. */
export const WHATS_NEW_SEEN_KEY = 'dockflow.whats-new.seen-date.v1';

/**
 * Entries newer than the last-seen date (UX §16 on-update prompt).
 * A missing/invalid seen date means first run: nothing is "new"
 * (the tour/setup checklist own first run), so no badge nags a
 * fresh install. Dates are ISO `YYYY-MM-DD`, compared lexically.
 */
export function unseenWhatsNew(
  entries: readonly WhatsNewEntry[],
  seenDate: string | null,
): WhatsNewEntry[] {
  if (!seenDate || !/^\d{4}-\d{2}-\d{2}$/.test(seenDate)) return [];
  return entries.filter((entry) => entry.date > seenDate);
}

export function loadWhatsNewSeenDate(): string | null {
  try {
    return localStorage.getItem(WHATS_NEW_SEEN_KEY);
  } catch {
    return null;
  }
}

/** Mark everything up to the newest entry as seen; returns that date. */
export function markWhatsNewSeen(entries: readonly WhatsNewEntry[]): string | null {
  const newest = entries[0]?.date ?? null;
  if (newest) {
    try {
      localStorage.setItem(WHATS_NEW_SEEN_KEY, newest);
    } catch {
      // Storage unavailable (private mode): badge simply reappears.
    }
  }
  return newest;
}


/** Date-only unseen check for shell surfaces that must not import the corpus. */
export function hasUnseenWhatsNew(latestDate: string, seenDate: string | null): boolean {
  return Boolean(seenDate && /^\d{4}-\d{2}-\d{2}$/.test(seenDate) && latestDate > seenDate);
}
