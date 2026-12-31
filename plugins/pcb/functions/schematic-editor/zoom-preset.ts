import type { Schematic } from '../schematic';
import { boundsOf } from './bounds-of';
import { clampScale } from './clamp-scale';
import { fitView } from './fit-view';
import { schematicBounds } from './schematic-bounds';
import { schematicItems } from './schematic-items';
import type { SchematicView } from './schematic-view';

export function zoomPreset(
  preset: 'fitSheet' | 'fitSelection' | 'actualSize' | 'in' | 'out',
  schematic: Schematic,
  selectionUuids: string[],
  viewport: { width: number; height: number },
  current: SchematicView,
): SchematicView {
  if (preset === 'in') return { ...current, scale: clampScale(current.scale * 1.25) };
  if (preset === 'out') return { ...current, scale: clampScale(current.scale * 0.8) };
  if (preset === 'actualSize') {
    // 100%: 1 mm = 96/25.4 px.
    const scale = 96 / 25.4;
    const centreX = (viewport.width / 2 - current.x) / current.scale;
    const centreY = (viewport.height / 2 - current.y) / current.scale;
    return {
      scale,
      x: viewport.width / 2 - centreX * scale,
      y: viewport.height / 2 - centreY * scale,
    };
  }
  if (preset === 'fitSelection' && selectionUuids.length > 0) {
    const items = schematicItems(schematic).filter((entry) => selectionUuids.includes(entry.uuid));
    if (items.length > 0)
      return fitView(
        boundsOf(
          items.flatMap((entry) => [
            [entry.bounds.minX, entry.bounds.minY] as [number, number],
            [entry.bounds.maxX, entry.bounds.maxY] as [number, number],
          ]),
        ),
        viewport,
      );
  }
  return fitView(schematicBounds(schematic), viewport);
}
