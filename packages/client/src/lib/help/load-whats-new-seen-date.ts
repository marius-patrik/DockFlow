import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { WHATS_NEW_SEEN_KEY } from './unseen-whats-new';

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
