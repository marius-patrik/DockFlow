import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import type { ArrangeMode } from '@dockflow/plugin-slide/functions/slide-operations';

export function arrangeShape(shapes: SlideShape[], id: string, mode: ArrangeMode): SlideShape[] {
  const index = shapes.findIndex((s) => s.id === id);
  if (index < 0) return shapes;
  const next = [...shapes];
  const [shape] = next.splice(index, 1);
  const target =
    mode === 'front'
      ? next.length
      : mode === 'back'
        ? 0
        : mode === 'forward'
          ? Math.min(next.length, index + 1)
          : Math.max(0, index - 1);
  next.splice(target, 0, shape!);
  return next;
}
