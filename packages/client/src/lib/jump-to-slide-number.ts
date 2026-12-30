import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

/** Typed number + Enter: hidden slides reachable by number. */
export function jumpToSlideNumber(deck: SlideDeck, typed: string): number | null {
  const n = Number.parseInt(typed, 10);
  if (!Number.isFinite(n) || n < 1 || n > deck.slides.length) return null;
  return n - 1;
}
