import type { Zone } from './board';

export function zoneLayers(zone: Zone): string[] {
  return zone.layers?.length ? [...zone.layers] : [zone.layer];
}
