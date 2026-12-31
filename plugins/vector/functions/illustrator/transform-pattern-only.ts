import { normalizePaint, type PatternPaint } from './model';

/** Transform pattern only (tilde-drag / Transform dialog toggles):
 * moves/rotates/scales the tile, artwork untouched. */
export function transformPatternOnly(
  paint: PatternPaint,
  t: { dx?: number; dy?: number; rotation?: number; scaleX?: number; scaleY?: number },
): PatternPaint {
  return normalizePaint({
    ...paint,
    offsetX: paint.offsetX + (t.dx ?? 0),
    offsetY: paint.offsetY + (t.dy ?? 0),
    rotation: paint.rotation + (t.rotation ?? 0),
    scaleX: (paint.scaleX ?? 1) * (t.scaleX ?? 1),
    scaleY: (paint.scaleY ?? 1) * (t.scaleY ?? 1),
  }) as PatternPaint;
}
