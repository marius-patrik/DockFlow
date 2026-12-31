import { colorToRgba01 } from '../color-to-rgba01';
import type { VectorDocument, VectorNode } from '../model';
import { paintBaseColor } from '../paint-base-color';

export function luminanceOf(node: VectorNode, doc: VectorDocument): number {
  const fill = node.appearance.items.find((i) => i.kind === 'fill' && i.visible);
  const color = fill ? paintBaseColor(fill.paint, doc.swatches) : null;
  if (!color) return 1;
  const rgba = colorToRgba01(color);
  return 0.2126 * rgba.r + 0.7152 * rgba.g + 0.0722 * rgba.b;
}
