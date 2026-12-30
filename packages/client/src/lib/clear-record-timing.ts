import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { clearTimings } from './clear-timings';

export function clearRecordTiming(deck: SlideDeck, slideIndex?: number): SlideDeck {
  return clearTimings(deck, slideIndex);
}
