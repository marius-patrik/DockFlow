import { childList } from '@dockflow/lib/pcb/child-list';
import { childLists } from '@dockflow/lib/pcb/child-lists';
import { headOf } from '@dockflow/lib/pcb/head-of';
import { scalarAt } from '@dockflow/lib/pcb/scalar-at';
import { atOf } from '@dockflow/lib/pcb/schematic-graphics/at-of';
import { num } from '@dockflow/lib/pcb/schematic-graphics/num';
import { parseEffects } from '@dockflow/lib/pcb/schematic-graphics/parse-effects';
import { parseFill } from '@dockflow/lib/pcb/schematic-graphics/parse-fill';
import { parseStroke } from '@dockflow/lib/pcb/schematic-graphics/parse-stroke';
import { ptsOf } from '@dockflow/lib/pcb/schematic-graphics/pts-of';
import type {
  SchematicGraphic,
  TableCell,
} from '@dockflow/lib/pcb/schematic-graphics/schematic-graphics-types';
import { uuidOf } from '@dockflow/lib/pcb/schematic-graphics/uuid-of';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function parseGraphic(node: SList, fallbackUuid: string): SchematicGraphic | null {
  const head = headOf(node);
  const uuid = uuidOf(node, fallbackUuid);
  const [x, y, angle] = atOf(node);
  if (head === 'text') {
    const href = scalarAt(childList(node, 'href') ?? node, 1);
    return {
      uuid,
      kind: 'text',
      text: scalarAt(node, 1) ?? '',
      x,
      y,
      ...(angle ? { angle } : {}),
      ...(href ? { href } : {}),
      ...parseEffects(node),
    };
  }
  if (head === 'text_box') {
    const size = childList(node, 'size');
    const href = scalarAt(childList(node, 'href') ?? node, 1);
    return {
      uuid,
      kind: 'text_box',
      text: scalarAt(node, 1) ?? '',
      x,
      y,
      width: num(size, 1, 25.4),
      height: num(size, 2, 12.7),
      ...(angle ? { angle } : {}),
      ...(href ? { href } : {}),
      stroke: parseStroke(node),
      fill: parseFill(node),
      ...parseEffects(node),
    };
  }
  if (head === 'polyline' || head === 'bezier') {
    return {
      uuid,
      kind: head,
      points: ptsOf(node),
      stroke: parseStroke(node),
      fill: parseFill(node),
    };
  }
  if (head === 'rectangle') {
    const start = childList(node, 'start');
    const end = childList(node, 'end');
    const sx = num(start, 1);
    const sy = num(start, 2);
    return {
      uuid,
      kind: 'rectangle',
      x: Math.min(sx, num(end, 1)),
      y: Math.min(sy, num(end, 2)),
      width: Math.abs(num(end, 1) - sx),
      height: Math.abs(num(end, 2) - sy),
      stroke: parseStroke(node),
      fill: parseFill(node),
    };
  }
  if (head === 'circle') {
    const center = childList(node, 'center');
    return {
      uuid,
      kind: 'circle',
      x: num(center, 1),
      y: num(center, 2),
      radius: num(childList(node, 'radius'), 1),
      stroke: parseStroke(node),
      fill: parseFill(node),
    };
  }
  if (head === 'arc') {
    const p = (h: string): [number, number] => [
      num(childList(node, h), 1),
      num(childList(node, h), 2),
    ];
    return {
      uuid,
      kind: 'arc',
      start: p('start'),
      mid: p('mid'),
      end: p('end'),
      stroke: parseStroke(node),
      fill: parseFill(node),
    };
  }
  if (head === 'image') {
    const data = scalarAt(childList(node, 'data') ?? node, 1) ?? '';
    return {
      uuid,
      kind: 'image',
      x,
      y,
      scale: num(childList(node, 'scale'), 1, 1) || 1,
      widthPx: num(childList(node, 'width_px'), 1),
      heightPx: num(childList(node, 'height_px'), 1),
      opacity: num(childList(node, 'opacity'), 1, 1),
      data,
    };
  }
  if (head === 'table') {
    const widths = childList(node, 'column_widths');
    const heights = childList(node, 'row_heights');
    const cellsNode = childList(node, 'cells');
    const cells: TableCell[] = (cellsNode ? childLists(cellsNode, 'table_cell') : []).map(
      (cell) => {
        const span = childList(cell, 'span');
        const href = scalarAt(childList(cell, 'href') ?? cell, 1);
        return {
          text: scalarAt(cell, 1) ?? '',
          ...(span && num(span, 1) > 1 ? { colSpan: num(span, 1) } : {}),
          ...(span && num(span, 2) > 1 ? { rowSpan: num(span, 2) } : {}),
          ...(href ? { href } : {}),
          style: parseEffects(cell),
        };
      },
    );
    const nums = (n: SList | undefined) =>
      n ? n.items.slice(1).map((i) => Number(i.kind === 'atom' ? i.value : 0) || 0) : [];
    return {
      uuid,
      kind: 'table',
      x,
      y,
      columnWidths: nums(widths),
      rowHeights: nums(heights),
      cells,
      stroke: parseStroke(node),
    };
  }
  return null;
}
