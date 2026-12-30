import type { AlignRelativeTo } from '@dockflow/plugin-slide/functions/slide-drawing';
import { type SlideDeck, type SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { type AlignMode } from '@dockflow/plugin-slide/functions/slide-operations';

/** Align shapes to the slide or to the selection bounding box. */
export function alignShapes(
  shapes: SlideShape[],
  ids: string[],
  mode: AlignMode,
  relativeTo: AlignRelativeTo,
  deck: Pick<SlideDeck, 'widthIn' | 'heightIn'>,
): SlideShape[] {
  const targets = shapes.filter((s) => ids.includes(s.id));
  if (targets.length === 0) return shapes;
  const box =
    relativeTo === 'slide' || targets.length === 1
      ? { x: 0, y: 0, w: deck.widthIn, h: deck.heightIn }
      : {
          x: Math.min(...targets.map((s) => s.x)),
          y: Math.min(...targets.map((s) => s.y)),
          w: Math.max(...targets.map((s) => s.x + s.w)) - Math.min(...targets.map((s) => s.x)),
          h: Math.max(...targets.map((s) => s.y + s.h)) - Math.min(...targets.map((s) => s.y)),
        };
  return shapes.map((shape) => {
    if (!ids.includes(shape.id)) return shape;
    switch (mode) {
      case 'left':
        return { ...shape, x: box.x };
      case 'center':
        return { ...shape, x: box.x + (box.w - shape.w) / 2 };
      case 'right':
        return { ...shape, x: box.x + box.w - shape.w };
      case 'top':
        return { ...shape, y: box.y };
      case 'middle':
        return { ...shape, y: box.y + (box.h - shape.h) / 2 };
      case 'bottom':
        return { ...shape, y: box.y + box.h - shape.h };
      default:
        return shape;
    }
  });
}
