import type { Zone } from './board';
import { normalizeZoneSettings } from './normalize-zone-settings';
import { newUuid } from './schematic';
import type { Point } from './zones';

export function createZone(input: {
  netId: number;
  layers: string[];
  polygon: Point[];
  name?: string | undefined;
  settings?: unknown;
}): Zone {
  const layers = input.layers.length ? input.layers : ['F.Cu'];
  return {
    uuid: newUuid(),
    netId: input.netId,
    layer: layers[0] as string,
    layers,
    ...(input.name ? { name: input.name } : {}),
    polygon: input.polygon,
    ...normalizeZoneSettings(input.settings),
  };
}
