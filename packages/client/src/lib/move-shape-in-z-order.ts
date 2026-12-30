import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

/** Move a shape one step in z-order from the selection pane. */
export function moveShapeInZOrder(
  shapes: SlideShape[],
  id: string,
  direction: 'up' | 'down',
): SlideShape[] {
  const index = shapes.findIndex((s) => s.id === id);
  const target = direction === 'up' ? index + 1 : index - 1;
  if (index < 0 || target < 0 || target >= shapes.length) return shapes;
  const next = [...shapes];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}
