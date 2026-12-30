import type { Schematic } from './schematic';
import type { OffGridItem } from './schematic-design-blocks';
import { snap } from './schematic-design-blocks-snap';

const offGrid = (value: number, gridMm: number) => Math.abs(value - snap(value, gridMm)) > 0.001;

export function gridAlignmentReport(schematic: Schematic, gridMm = 1.27): OffGridItem[] {
  const grid = gridMm > 0 ? gridMm : 1.27;
  const items: OffGridItem[] = [];
  const add = (kind: OffGridItem['kind'], uuid: string, label: string, x: number, y: number) => {
    if (offGrid(x, grid) || offGrid(y, grid))
      items.push({ kind, uuid, label, x, y, snappedX: snap(x, grid), snappedY: snap(y, grid) });
  };
  for (const symbol of schematic.symbols)
    add('symbol', symbol.uuid, symbol.reference, symbol.x, symbol.y);
  for (const wire of schematic.wires) {
    const point = wire.points.find(([x, y]) => offGrid(x, grid) || offGrid(y, grid));
    if (point) add('wire', wire.uuid, 'Wire', point[0], point[1]);
  }
  for (const label of schematic.labels) add('label', label.uuid, label.text, label.x, label.y);
  for (const junction of schematic.junctions)
    add('junction', junction.uuid, 'Junction', junction.x, junction.y);
  for (const nc of schematic.noConnects) add('noConnect', nc.uuid, 'No-connect', nc.x, nc.y);
  return items;
}
