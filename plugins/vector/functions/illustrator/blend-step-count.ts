import { colorToRgba01 } from './color-to-rgba01';
import { type BlendSpec, nodeBounds, type VectorDocument, type VectorNode } from './model';
import { paintBaseColor } from './paint-base-color';

/** Intermediate step count for a blend between two sources. */
export function blendStepCount(
  spec: BlendSpec,
  first: VectorNode,
  second: VectorNode,
  doc: VectorDocument,
): number {
  if (spec.spacing === 'specified-steps') return Math.max(0, Math.round(spec.steps));
  const a = nodeBounds(first);
  const b = nodeBounds(second);
  const dist = Math.hypot(
    b.x + b.width / 2 - (a.x + a.width / 2),
    b.y + b.height / 2 - (a.y + a.height / 2),
  );
  if (spec.spacing === 'specified-distance')
    return Math.max(0, Math.floor(dist / Math.max(spec.distance, 1)) - 1);
  // Smooth colour: steps from the largest colour-channel difference.
  const colourOf = (node: VectorNode): string => {
    const fill = node.appearance.items.find((item) => item.kind === 'fill' && item.visible);
    return (fill && paintBaseColor(fill.paint, doc.swatches)) || '#000000';
  };
  const ca = colorToRgba01(colourOf(first));
  const cb = colorToRgba01(colourOf(second));
  const delta = Math.max(Math.abs(ca.r - cb.r), Math.abs(ca.g - cb.g), Math.abs(ca.b - cb.b));
  return Math.max(1, Math.min(256, Math.round(delta * 255)));
}
