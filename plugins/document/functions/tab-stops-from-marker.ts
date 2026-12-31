import { normalizeTabStops } from './normalize-tab-stops';
import type { TabStop } from './paragraph-format';

export function tabStopsFromMarker(value: string): TabStop[] | null {
  return normalizeTabStops(
    value.split(',').map((part) => {
      const [positionCm, alignment, leader] = part.split(':');
      return { positionCm: Number(positionCm), alignment, leader };
    }),
  );
}
