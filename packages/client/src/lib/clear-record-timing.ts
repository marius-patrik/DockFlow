import { clearTimings } from './clear-timings';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function clearRecordTiming(deck: SlideDeck, slideIndex?: number): SlideDeck {
  return clearTimings(deck, slideIndex);
}
