import {
  TAB_LEADERS,
  TAB_STOP_ALIGNMENTS,
  type TabLeader,
  type TabStop,
  type TabStopAlignment,
} from '@dockflow/lib/document/paragraph-format';
import { finiteIn } from '@dockflow/lib/document/paragraph-format-finite-in';

/** Validate/clamp raw tab stops (array, or JSON string from HTML attrs). */
export function normalizeTabStops(value: unknown): TabStop[] | null {
  let raw: unknown = value;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      // Invalid tab-stop JSON from an attribute: no stops to apply.
      return null;
    }
  }
  if (!Array.isArray(raw)) return null;
  const stops: TabStop[] = [];
  for (const entry of raw.slice(0, 32)) {
    if (!entry || typeof entry !== 'object') continue;
    const stop = entry as Record<string, unknown>;
    const positionCm = finiteIn(stop.positionCm, 0.1, 30);
    if (positionCm === null) continue;
    stops.push({
      positionCm: Number(positionCm.toFixed(2)),
      alignment: TAB_STOP_ALIGNMENTS.includes(stop.alignment as TabStopAlignment)
        ? (stop.alignment as TabStopAlignment)
        : 'left',
      leader: TAB_LEADERS.includes(stop.leader as TabLeader) ? (stop.leader as TabLeader) : 'none',
    });
  }
  stops.sort((a, b) => a.positionCm - b.positionCm);
  const deduped = stops.filter(
    (stop, i) => i === 0 || stop.positionCm !== stops[i - 1]!.positionCm,
  );
  return deduped.length ? deduped : null;
}
