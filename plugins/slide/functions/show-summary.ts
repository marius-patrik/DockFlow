import { normalizeShowSettings } from './normalize-show-settings';
import { showSequence } from './show-sequence';
import type { SlideDeck } from './slide-model';

export function showSummary(deck: SlideDeck): string {
  const s = normalizeShowSettings(deck.showSettings);
  const seq = showSequence(deck);
  return `${s.type} show, ${seq.length} slides, ${s.advanceMode} advance${s.loop ? ', loop' : ''}${s.presenterView ? ', presenter view' : ''}${s.captions ? ', captions' : ''}`;
}
