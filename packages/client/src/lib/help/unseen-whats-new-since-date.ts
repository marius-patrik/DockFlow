import type { WhatsNewEntry } from './whats-new';

/**
 * Entries newer than the last-seen date (UX §16 on-update prompt).
 * A missing/invalid seen date means first run: nothing is "new"
 * (the tour/setup checklist own first run), so no badge nags a
 * fresh install. Dates are ISO `YYYY-MM-DD`, compared lexically.
 */
export function unseenWhatsNewSinceDate(
  entries: readonly WhatsNewEntry[],
  seenDate: string | null,
): WhatsNewEntry[] {
  if (!seenDate || !/^\d{4}-\d{2}-\d{2}$/.test(seenDate)) return [];
  return entries.filter((entry) => entry.date > seenDate);
}
