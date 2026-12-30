import { clampScale } from './clamp-scale';
import type { Bounds } from './schematic-editor-types';
import type { SchematicView } from './schematic-view';

export function fitView(
  bounds: Bounds | null,
  viewport: { width: number; height: number },
  padding = 40,
): SchematicView {
  if (!bounds || viewport.width <= 0 || viewport.height <= 0)
    return { x: padding, y: padding, scale: 4 };
  const width = Math.max(1, bounds.maxX - bounds.minX);
  const height = Math.max(1, bounds.maxY - bounds.minY);
  const scale = clampScale(
    Math.min((viewport.width - padding * 2) / width, (viewport.height - padding * 2) / height),
  );
  return {
    scale,
    x: (viewport.width - width * scale) / 2 - bounds.minX * scale,
    y: (viewport.height - height * scale) / 2 - bounds.minY * scale,
  };
}
