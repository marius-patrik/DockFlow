import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { blankDeck, type SlideDeck, slideDeckSchema } from '../../functions/slide-model';

export const SLIDE_LOCAL_KEY = 'dockflow-slide-deck';

/** Load the locally mirrored deck, falling back to a fresh deck. */
export function loadLocalSlideDeck(): SlideDeck {
  try {
    const raw = readScopedMirror(SLIDE_LOCAL_KEY);
    if (raw) return slideDeckSchema.parse(JSON.parse(raw));
  } catch {
    /* fresh deck */
  }
  return blankDeck();
}
