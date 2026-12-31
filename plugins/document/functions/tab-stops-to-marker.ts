import type { TabStop } from './paragraph-format';

/** Compact marker form: `2.54:left:dots,7.62:right:none`. */
export function tabStopsToMarker(stops: TabStop[]): string {
  return stops.map((s) => `${s.positionCm.toFixed(2)}:${s.alignment}:${s.leader}`).join(',');
}
