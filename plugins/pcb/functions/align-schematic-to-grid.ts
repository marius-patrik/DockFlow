import { gridAlignmentReport } from './grid-alignment-report';
import type { Schematic } from './schematic';
import type { OffGridItem } from './schematic-design-blocks';
import { snap } from './schematic-design-blocks-snap';

export function alignSchematicToGrid(
  schematic: Schematic,
  gridMm = 1.27,
): { schematic: Schematic; moved: OffGridItem[] } {
  const grid = gridMm > 0 ? gridMm : 1.27;
  const moved = gridAlignmentReport(schematic, grid);
  return {
    schematic: {
      ...schematic,
      symbols: schematic.symbols.map((s) => ({ ...s, x: snap(s.x, grid), y: snap(s.y, grid) })),
      wires: schematic.wires.map((w) => ({
        ...w,
        points: w.points.map(([x, y]) => [snap(x, grid), snap(y, grid)] as [number, number]),
      })),
      labels: schematic.labels.map((l) => ({ ...l, x: snap(l.x, grid), y: snap(l.y, grid) })),
      junctions: schematic.junctions.map((j) => ({ ...j, x: snap(j.x, grid), y: snap(j.y, grid) })),
      noConnects: schematic.noConnects.map((n) => ({
        ...n,
        x: snap(n.x, grid),
        y: snap(n.y, grid),
      })),
    },
    moved,
  };
}
