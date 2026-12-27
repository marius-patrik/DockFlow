import type { SlideDeck } from '@/lib/slide-model';
import { SLIDE_LOCAL_KEY } from './load-local-slide-deck';

/** Mirror the deck to localStorage (Postgres save is explicit via File menu). */
export function persistSlideDeck(deck: SlideDeck): void {
  localStorage.setItem(SLIDE_LOCAL_KEY, JSON.stringify(deck));
}
