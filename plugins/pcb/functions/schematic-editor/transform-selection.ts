import type { Schematic } from '../schematic';
import type { PointTransform } from './schematic-editor-types';
import { selected } from './selected';

export function transformSelection(
  schematic: Schematic,
  uuids: string[],
  transform: PointTransform,
  symbolAngleDelta = 0,
  mirrorAxis?: 'x' | 'y',
): Schematic {
  const ids = selected(uuids);
  return {
    ...schematic,
    symbols: schematic.symbols.map((placed) => {
      if (!ids.has(placed.uuid)) return placed;
      const [x, y] = transform(placed.x, placed.y);
      const mirror =
        mirrorAxis === undefined
          ? placed.mirror
          : placed.mirror === mirrorAxis
            ? undefined
            : placed.mirror === undefined
              ? mirrorAxis
              : placed.mirror;
      return {
        ...placed,
        x,
        y,
        angle: (((placed.angle + symbolAngleDelta) % 360) + 360) % 360,
        ...(mirror ? { mirror } : { mirror: undefined }),
      };
    }),
    wires: schematic.wires.map((wire) =>
      ids.has(wire.uuid) ? { ...wire, points: wire.points.map(([x, y]) => transform(x, y)) } : wire,
    ),
    labels: schematic.labels.map((label) => {
      if (!ids.has(label.uuid)) return label;
      const [x, y] = transform(label.x, label.y);
      return { ...label, x, y };
    }),
    junctions: schematic.junctions.map((junction) => {
      if (!ids.has(junction.uuid)) return junction;
      const [x, y] = transform(junction.x, junction.y);
      return { ...junction, x, y };
    }),
    noConnects: schematic.noConnects.map((nc) => {
      if (!ids.has(nc.uuid)) return nc;
      const [x, y] = transform(nc.x, nc.y);
      return { ...nc, x, y };
    }),
  };
}
