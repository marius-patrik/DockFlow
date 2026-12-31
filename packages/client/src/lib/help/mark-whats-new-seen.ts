import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { WHATS_NEW_SEEN_KEY } from './unseen-whats-new';
import type { WhatsNewEntry } from './whats-new';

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
