import { colorToRgba01 } from './color-to-rgba01';
import { resamplePolygon } from './containers-resample-polygon';
import {
  type Appearance,
  flattenSubpath,
  newId,
  nodeSubpaths,
  type Subpath,
  solidPaint,
  type VectorDocument,
  type VectorNode,
} from './model';
import { paintBaseColor } from './paint-base-color';
import { rgba01ToHex } from './rgba01-to-hex';

function interpolateAppearance(
  a: Appearance,
  b: Appearance,
  t: number,
  doc: VectorDocument,
): Appearance {
  const items = a.items.map((item, index) => {
    const other = b.items[index] ?? b.items[b.items.length - 1];
    if (!other) return item;
    const colourA = paintBaseColor(item.paint, doc.swatches);
    const colourB = paintBaseColor(other.paint, doc.swatches);
    let paint = item.paint;
    if (colourA && colourB) {
      const ca = colorToRgba01(colourA);
      const cb = colorToRgba01(colourB);
      paint = solidPaint(
        rgba01ToHex({
          r: ca.r + (cb.r - ca.r) * t,
          g: ca.g + (cb.g - ca.g) * t,
          b: ca.b + (cb.b - ca.b) * t,
          a: 1,
        }),
      );
    }
    return {
      ...item,
      paint,
      opacity: item.opacity + (other.opacity - item.opacity) * t,
      stroke:
        item.stroke && other.stroke
          ? {
              ...item.stroke,
              weight: item.stroke.weight + (other.stroke.weight - item.stroke.weight) * t,
            }
          : item.stroke,
    };
  });
  return { items, opacity: a.opacity + (b.opacity - a.opacity) * t };
}

/** One interpolated blend intermediate at t (0 = first, 1 = second). */
export function blendIntermediate(
  doc: VectorDocument,
  first: VectorNode,
  second: VectorNode,
  t: number,
): VectorNode {
  const aPaths = nodeSubpaths(first);
  const bPaths = nodeSubpaths(second);
  const count = Math.max(aPaths.length, bPaths.length);
  const subpaths: Subpath[] = [];
  for (let i = 0; i < count; i++) {
    const a = aPaths[Math.min(i, aPaths.length - 1)];
    const b = bPaths[Math.min(i, bPaths.length - 1)];
    if (!a || !b) continue;
    const closed = a.closed && b.closed;
    const samples = 64;
    const aPoints = resamplePolygon(flattenSubpath(a, 24), samples, closed);
    const bPoints = resamplePolygon(flattenSubpath(b, 24), samples, closed);
    subpaths.push({
      closed,
      anchors: aPoints.map((point, index) => ({
        point: {
          x: point.x + ((bPoints[index]?.x ?? point.x) - point.x) * t,
          y: point.y + ((bPoints[index]?.y ?? point.y) - point.y) * t,
        },
      })),
    });
  }
  return {
    kind: 'path',
    id: newId('blend-step'),
    name: 'Blend step',
    subpaths,
    appearance: interpolateAppearance(first.appearance, second.appearance, t, doc),
    visible: true,
    locked: false,
  };
}
