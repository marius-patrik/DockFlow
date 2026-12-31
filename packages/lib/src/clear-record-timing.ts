import { clearTimings } from '@dockflow/lib/clear-timings';
import type { SlideDeck } from '@dockflow/lib/slide/slide-model';

export function clearRecordTiming(deck: SlideDeck, slideIndex?: number): SlideDeck {
  return clearTimings(deck, slideIndex);
}
