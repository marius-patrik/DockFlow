import type { OrderedEntry } from './video-chapters';
import { round3 } from './video-chapters-round3';

/** Map a virtual (edition) position back to its source segment + offset. */
export function mapVirtualPosition(
  entries: OrderedEntry[],
  virtualSec: number,
): { entry: OrderedEntry; sourceSec: number } | null {
  const at = Math.max(0, virtualSec || 0);
  for (const entry of entries) {
    if (at >= entry.virtualStartSec && at < entry.virtualEndSec)
      return { entry, sourceSec: round3(entry.sourceStartSec + (at - entry.virtualStartSec)) };
  }
  const last = entries[entries.length - 1];
  if (last && at >= last.virtualEndSec) return { entry: last, sourceSec: last.sourceEndSec };
  return null;
}
