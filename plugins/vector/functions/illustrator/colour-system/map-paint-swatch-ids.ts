import type { Paint } from '../model';

export function mapPaintSwatchIds(paint: Paint, repoint: Map<string, string>): Paint {
  if (paint.type === 'solid' && paint.swatchId && repoint.has(paint.swatchId))
    return { ...paint, swatchId: repoint.get(paint.swatchId) };
  if (paint.type === 'gradient')
    return {
      ...paint,
      stops: paint.stops.map((s) =>
        s.swatchId && repoint.has(s.swatchId) ? { ...s, swatchId: repoint.get(s.swatchId) } : s,
      ),
    };
  return paint;
}
