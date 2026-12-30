import { clearTimings } from './clear-timings';
import type { SlideDeck } from './slide-model';

export function clearRecordTiming(deck: SlideDeck, slideIndex?: number): SlideDeck {
  return clearTimings(deck, slideIndex);
}
