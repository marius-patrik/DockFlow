import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { normalizeShowSettings } from './normalize-show-settings';
import { showSequence } from './show-sequence';

export function showSummary(deck: SlideDeck): string {
  const s = normalizeShowSettings(deck.showSettings);
  const seq = showSequence(deck);
  return `${s.type} show, ${seq.length} slides, ${s.advanceMode} advance${s.loop ? ', loop' : ''}${s.presenterView ? ', presenter view' : ''}${s.captions ? ', captions' : ''}`;
}
