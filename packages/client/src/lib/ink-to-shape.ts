import { inkBounds } from './ink-bounds';
import { isClosedStroke } from './is-closed-stroke';
import { recogniseInk } from './recognise-ink';
import { makeSlideShape, type SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

/** Replace an ink stroke with the recognised geometric shape (or a
 * closed/open freeform when unrecognised and `freeform` is set). */
export function inkToShape(shape: SlideShape, freeform = false): SlideShape | null {
  const kind = recogniseInk(shape.inkPoints);
  if (!kind && !freeform) return null;
  const b = inkBounds(shape.inkPoints);
  if (!kind)
    return {
      ...shape,
      name: 'Freeform',
      inkClosed: shape.inkClosed || isClosedStroke(shape.inkPoints),
    };
  const first = shape.inkPoints[0]!;
  const last = shape.inkPoints[shape.inkPoints.length - 1]!;
  return makeSlideShape({
    kind,
    name: kind === 'line' ? 'Line' : (kind[0] ?? '').toUpperCase() + kind.slice(1),
    x: kind === 'line' ? Math.min(first.x, last.x) : b.x,
    y: kind === 'line' ? Math.min(first.y, last.y) : b.y,
    w: kind === 'line' ? Math.max(0.05, Math.abs(last.x - first.x)) : b.w,
    h: kind === 'line' ? Math.max(0.05, Math.abs(last.y - first.y)) : b.h,
    flipH: kind === 'line' && last.x < first.x,
    flipV: kind === 'line' && last.y < first.y,
    lineColor: shape.lineColor,
    color: shape.color,
    lineWidth: shape.inkWidthPt,
    opacity: shape.opacity,
    fill: 'transparent',
    fillType: 'none',
  });
}
