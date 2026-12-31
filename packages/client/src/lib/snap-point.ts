import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import type { SnapResult } from '@dockflow/plugin-slide/functions/slide-view';
import { normalizeViewSettings } from './normalize-view-settings';

/** Snap a point (inches) to grid, guides and shape edges/centres. */
export function snapPoint(
  deck: SlideDeck,
  slideIndex: number,
  x: number,
  y: number,
  thresholdIn = 0.08,
): SnapResult {
  const s = normalizeViewSettings(deck.viewSettings);
  const slide = deck.slides[slideIndex];
  const xs: Array<{ value: number; source: string }> = [];
  const ys: Array<{ value: number; source: string }> = [];
  if (s.snapToGrid && s.gridSpacingIn > 0) {
    xs.push({ value: Math.round(x / s.gridSpacingIn) * s.gridSpacingIn, source: 'grid' });
    ys.push({ value: Math.round(y / s.gridSpacingIn) * s.gridSpacingIn, source: 'grid' });
  }
  if (s.snapToGuides) {
    for (const g of s.guides) {
      if (g.orientation === 'vertical') xs.push({ value: g.positionIn, source: 'guide' });
      else ys.push({ value: g.positionIn, source: 'guide' });
    }
  }
  if (s.snapToShapes && slide) {
    for (const sh of slide.shapes) {
      xs.push(
        { value: sh.x, source: 'shape' },
        { value: sh.x + sh.w / 2, source: 'shape' },
        { value: sh.x + sh.w, source: 'shape' },
      );
      ys.push(
        { value: sh.y, source: 'shape' },
        { value: sh.y + sh.h / 2, source: 'shape' },
        { value: sh.y + sh.h, source: 'shape' },
      );
    }
  }
  const pick = (value: number, candidates: Array<{ value: number; source: string }>) => {
    let best = { value, source: '' };
    let bestDist = thresholdIn;
    for (const c of candidates) {
      const d = Math.abs(c.value - value);
      if (d <= bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  };
  const px = pick(x, xs);
  const py = pick(y, ys);
  return { x: px.value, y: py.value, snappedX: px.source, snappedY: py.source };
}
