import type { Rect } from './artboard-view';
import type { RepeatSpec, Vec } from './model';

/** Dragging a repeat handle back to a spec patch. */
export function repeatHandleDrag(
  spec: RepeatSpec,
  bounds: Rect,
  handleId: string,
  to: Vec,
): Partial<RepeatSpec> {
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  switch (handleId) {
    case 'radius':
      return { radius: Math.max(0, Math.hypot(to.x - centre.x, to.y - centre.y)) };
    case 'angle':
      return {
        angle: ((Math.atan2(to.y - centre.y, to.x - centre.x) * 180) / Math.PI + 90 + 360) % 360,
      };
    case 'spacing-x':
      return { spacingX: Math.max(0, to.x - (bounds.x + bounds.width)) };
    case 'spacing-y':
      return { spacingY: Math.max(0, to.y - (bounds.y + bounds.height)) };
    case 'offset': {
      const a = (spec.angle * Math.PI) / 180;
      const normal = { x: Math.cos(a + Math.PI / 2), y: Math.sin(a + Math.PI / 2) };
      return { mirrorOffset: (to.x - centre.x) * normal.x + (to.y - centre.y) * normal.y };
    }
    case 'axis':
      return { angle: (Math.atan2(to.y - centre.y, to.x - centre.x) * 180) / Math.PI };
    default:
      return {};
  }
}
