import type { Zone } from './board';
import { normalizeZoneSettings } from './normalize-zone-settings';

/** Copy every fill/keepout setting (not geometry, net or layers). */
export function copyZoneSettings(from: Zone, to: Zone): Zone {
  return { ...to, ...normalizeZoneSettings(from) };
}
