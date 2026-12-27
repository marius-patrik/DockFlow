import { blankDeck, type SlideDeck, slideDeckSchema } from '@/lib/slide-model';

export const SLIDE_LOCAL_KEY = 'dockflow-slide-deck';

/** Load the locally mirrored deck, falling back to a fresh deck. */
export function loadLocalSlideDeck(): SlideDeck {
  try {
    const raw = localStorage.getItem(SLIDE_LOCAL_KEY);
    if (raw) return slideDeckSchema.parse(JSON.parse(raw));
  } catch {
    /* fresh deck */
  }
  return blankDeck();
}
