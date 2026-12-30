import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import type { WhatsNewEntry } from './whats-new';
import { whatsNewEntryKey } from './whats-new-entry-key';

export type WhatsNewVerdict =
  | { kind: 'first-run'; seenKey: string }
  | { kind: 'up-to-date'; seenKey: string }
  | { kind: 'unseen'; seenKey: string; unseen: WhatsNewEntry[] };

/** localStorage key holding the newest what's-new date the user saw. */
export const WHATS_NEW_SEEN_KEY = 'dockflow.whats-new.seen-date.v1';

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
export { hasUnseenWhatsNew } from './has-unseen-whats-new';
export { loadWhatsNewSeenDate } from './load-whats-new-seen-date';
