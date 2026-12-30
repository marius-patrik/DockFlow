import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { WhatsNewEntry } from './whats-new';
import { whatsNewEntryKey } from './whats-new-entry-key';

export type WhatsNewVerdict =
  | { kind: 'first-run'; seenKey: string }
  | { kind: 'up-to-date'; seenKey: string }
  | { kind: 'unseen'; seenKey: string; unseen: WhatsNewEntry[] };

/**
 * On-update what's-new verdict (UX §16, TODO row 51). Entries are
 * newest first. No stored key means first run: seed silently so a
 * new user is never nagged about history. A stored key matching an
 * entry means everything above it arrived since the last visit. A
 * stored key matching nothing (entries pruned/rewritten) seeds
 * silently again rather than replaying the whole list.
 */
export function unseenWhatsNew(
  entries: WhatsNewEntry[],
  storedKey: string | null,
): WhatsNewVerdict {
  const newest = entries[0];
  if (!newest) return { kind: 'up-to-date', seenKey: storedKey ?? '' };
  const seenKey = whatsNewEntryKey(newest);
  if (!storedKey) return { kind: 'first-run', seenKey };
  if (storedKey === seenKey) return { kind: 'up-to-date', seenKey };
  const index = entries.findIndex((entry) => whatsNewEntryKey(entry) === storedKey);
  if (index <= 0) return { kind: 'first-run', seenKey };
  return { kind: 'unseen', seenKey, unseen: entries.slice(0, index) };
}

/** localStorage key holding the newest what's-new date the user saw. */
export const WHATS_NEW_SEEN_KEY = 'dockflow.whats-new.seen-date.v1';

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

export function loadWhatsNewSeenDate(): string | null {
  try {
    return readScopedMirror(WHATS_NEW_SEEN_KEY);
  } catch (error) {
    ignoreCaughtError(
      'load whats-new seen date',
      error,
      'an unreadable mirror reads as never seen, so whats-new shows again',
    );
    return null;
  }
}

/** Mark everything up to the newest entry as seen; returns that date. */
export function markWhatsNewSeen(entries: readonly WhatsNewEntry[]): string | null {
  const newest = entries[0]?.date ?? null;
  if (newest) {
    try {
      writeScopedMirror(WHATS_NEW_SEEN_KEY, newest);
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
