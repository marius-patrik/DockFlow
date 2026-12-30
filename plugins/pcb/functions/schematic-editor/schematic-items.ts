import type { Schematic } from '../schematic';
import { boundsOf } from './bounds-of';
import type { Bounds, SchematicItem, SchematicItemKind } from './schematic-editor-types';
import { symbolBounds } from './symbol-bounds';

export function schematicItems(schematic: Schematic): SchematicItem[] {
  const item = (
    uuid: string,
    kind: SchematicItemKind,
    label: string,
    bounds: Bounds,
  ): SchematicItem => ({
    uuid,
    kind,
    label,
    bounds,
    centre: [(bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2],
  });
  return [
    ...schematic.symbols.map((placed) =>
      item(
        placed.uuid,
        'symbol',
        `${placed.reference} ${placed.value}`.trim(),
        symbolBounds(schematic, placed),
      ),
    ),
    ...schematic.wires.map((wire) =>
      item(wire.uuid, 'wire', `Wire (${wire.points.length} pts)`, boundsOf(wire.points, 0.5)),
    ),
    ...schematic.labels.map((label) =>
      item(
        label.uuid,
        'label',
        label.text,
        boundsOf(
          [
            [label.x, label.y],
            [label.x + Math.max(2.54, label.text.length * 1.27), label.y - 1.27],
          ],
          0.5,
        ),
      ),
    ),
    ...schematic.junctions.map((junction) =>
      item(junction.uuid, 'junction', 'Junction', boundsOf([[junction.x, junction.y]], 0.75)),
    ),
    ...schematic.noConnects.map((nc) =>
      item(nc.uuid, 'noConnect', 'No-connect', boundsOf([[nc.x, nc.y]], 0.75)),
    ),
  ];
}
