import type { Vec } from './model';
import { type ShapeWidget, shapeWidgets } from './shape-widgets';
import type { ShapeNode } from './shapes';

/** Nearest widget within tolerance; live-shape widgets win ties. */
export function hitShapeWidget(
  node: ShapeNode,
  point: Vec,
  tolerance: number,
): ShapeWidget | undefined {
  let best: ShapeWidget | undefined;
  let bestDistance = tolerance;
  for (const widget of shapeWidgets(node)) {
    const distance = Math.hypot(widget.point.x - point.x, widget.point.y - point.y);
    if (distance <= bestDistance) {
      best = widget;
      bestDistance = distance;
    }
  }
  return best;
}
