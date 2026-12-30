import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { normalizeShowSettings } from './normalize-show-settings';

/** Captions bar text: first notes line (live speech stays open). */
export function captionText(deck: SlideDeck, slideIndex: number): string {
  if (!normalizeShowSettings(deck.showSettings).captions) return '';
  return (deck.slides[slideIndex]?.notes ?? '').split('\n')[0]?.trim() ?? '';
}
