import {
  blankDeck,
  type SlideDeck,
  slideDeckSchema,
} from '@dockflow/plugin-slide/functions/slide-model';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';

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
