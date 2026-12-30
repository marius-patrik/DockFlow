import { displayZoneIndexAtPoint } from './display-zone-index-at-point';
import type { WindowRect } from './window-types';

/** Zone a window belongs to, by its centre. */
export function displayZoneIndexForRect(zones: WindowRect[], rect: WindowRect): number {
  return displayZoneIndexAtPoint(zones, rect.x + rect.width / 2, rect.y + rect.height / 2);
}
