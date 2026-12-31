import type {
  BoardGraphic,
  BoardGraphicKind,
  DimensionKind,
  DimensionPayload,
} from '@dockflow/lib/pcb/board/board-types';
import { num } from '@dockflow/lib/pcb/board/num';
import { pointOf } from '@dockflow/lib/pcb/board/point-of';
import { childList } from '@dockflow/lib/pcb/child-list';
import { childLists } from '@dockflow/lib/pcb/child-lists';
import { scalarAt } from '@dockflow/lib/pcb/scalar-at';
import { newUuid } from '@dockflow/lib/pcb/schematic';
import type { SList } from '@dockflow/lib/pcb/sexpr';

/** Parse one graphic/dimension/image/table node (slice 25). */
export function parseGraphic(node: SList, head: string): BoardGraphic {
  const uuid = scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid();
  const layer = scalarAt(childList(node, 'layer') ?? node, 1) ?? 'F.SilkS';
  const stroke = childList(node, 'stroke');
  const width = num(childList(stroke ?? node, 'width'), 1) || 0.1;
  const strokeType = scalarAt(childList(stroke ?? node, 'type') ?? node, 1);
  const effects = childList(node, 'effects');
  const font = effects ? childList(effects, 'font') : undefined;
  const justifyNode = effects ? childList(effects, 'justify') : undefined;
  const justifyValues = justifyNode
    ? justifyNode.items.slice(1).map((n) => (n.kind === 'list' ? '' : n.value))
    : [];
  const textProps = {
    ...(font ? { fontSize: num(childList(font, 'size'), 1) || 1 } : {}),
    ...(font && childList(font, 'thickness')
      ? { thickness: num(childList(font, 'thickness'), 1) }
      : {}),
    ...(font && scalarAt(childList(font, 'bold') ?? font, 1) === 'yes' ? { bold: true } : {}),
    ...(font && scalarAt(childList(font, 'italic') ?? font, 1) === 'yes' ? { italic: true } : {}),
    ...(justifyValues.includes('left')
      ? { justify: 'left' as const }
      : justifyValues.includes('right')
        ? { justify: 'right' as const }
        : {}),
    ...(justifyValues.includes('mirror') ? { mirrored: true } : {}),
  };
  if (head === 'dimension') {
    const pts = childList(node, 'pts');
    const xy = pts ? childLists(pts, 'xy') : [];
    const format = childList(node, 'format');
    const style = childList(node, 'style');
    const kind = (scalarAt(childList(node, 'type') ?? node, 1) ?? 'aligned') as DimensionKind;
    return {
      uuid,
      kind: 'dimension',
      layer,
      width: num(childList(style ?? node, 'thickness'), 1) || 0.1,
      start: pointOf(xy[0]),
      end: pointOf(xy[1]),
      dimension: {
        kind: ['aligned', 'orthogonal', 'leader', 'radial', 'angular'].includes(kind)
          ? kind
          : 'aligned',
        height: num(childList(node, 'height'), 1),
        units: (['mm', 'mil', 'inch'].includes(
          scalarAt(childList(format ?? node, 'units') ?? node, 1) ?? '',
        )
          ? scalarAt(childList(format ?? node, 'units') ?? node, 1)
          : 'mm') as DimensionPayload['units'],
        precision: num(childList(format ?? node, 'precision'), 1),
        ...(scalarAt(childList(format ?? node, 'prefix') ?? node, 1)
          ? { prefix: scalarAt(childList(format ?? node, 'prefix') ?? node, 1) as string }
          : {}),
        ...(scalarAt(childList(format ?? node, 'suffix') ?? node, 1)
          ? { suffix: scalarAt(childList(format ?? node, 'suffix') ?? node, 1) as string }
          : {}),
        textPosition: (['middle', 'start', 'end'].includes(
          scalarAt(childList(style ?? node, 'text_position') ?? node, 1) ?? '',
        )
          ? scalarAt(childList(style ?? node, 'text_position') ?? node, 1)
          : 'middle') as DimensionPayload['textPosition'],
        arrowLength: num(childList(style ?? node, 'arrow_length'), 1) || 1,
        ...(scalarAt(childList(node, 'orientation') ?? node, 1) === 'vertical'
          ? { axis: 'y' as const }
          : {}),
        ...(xy[2] ? { third: pointOf(xy[2]) } : {}),
      },
      ...textProps,
    };
  }
  if (head === 'image') {
    const at = childList(node, 'at');
    const scale = num(childList(node, 'scale'), 1) || 1;
    return {
      uuid,
      kind: 'image',
      layer,
      width: 0,
      start: pointOf(at),
      end: [pointOf(at)[0] + 20 * scale, pointOf(at)[1] + 20 * scale],
      image: {
        dataUrl: scalarAt(childList(node, 'data') ?? node, 1) ?? '',
        opacity: num(childList(node, 'opacity'), 1) || 0.6,
      },
    };
  }
  if (head === 'table') {
    const at = childList(node, 'at');
    const columnCount = Math.max(1, num(childList(node, 'column_count'), 1) || 1);
    const cellsNode = childList(node, 'cells');
    const cells = cellsNode ? childLists(cellsNode, 'table_cell') : [];
    const rows: string[][] = [];
    cells.forEach((cell, index) => {
      const row = Math.floor(index / columnCount);
      rows[row] ??= [];
      (rows[row] as string[]).push(scalarAt(cell, 1) ?? '');
    });
    const widthsNode = childList(node, 'column_widths');
    return {
      uuid,
      kind: 'table',
      layer,
      width,
      start: pointOf(at),
      end: pointOf(childList(node, 'end')),
      table: {
        rows,
        columnWidths: widthsNode
          ? widthsNode.items.slice(1).map((n) => Number(n.kind === 'list' ? 0 : n.value) || 10)
          : Array.from({ length: columnCount }, () => 20),
        rowHeight: num(childList(node, 'row_height'), 1) || 5,
      },
      ...textProps,
    };
  }
  const locked = node.items.some((n) => n.kind === 'atom' && n.value === 'locked');
  const start = childList(node, 'start') ?? childList(node, 'center') ?? childList(node, 'at');
  const kind: BoardGraphicKind =
    head === 'gr_rect'
      ? 'rect'
      : head === 'gr_circle'
        ? 'circle'
        : head === 'gr_arc'
          ? 'arc'
          : head === 'gr_text_box'
            ? 'textbox'
            : head === 'gr_text'
              ? 'text'
              : 'line';
  return {
    uuid,
    kind,
    layer,
    width,
    start: pointOf(start),
    end: pointOf(childList(node, 'end')),
    ...(head === 'gr_arc' ? { mid: pointOf(childList(node, 'mid')) } : {}),
    ...(kind === 'text' || kind === 'textbox' ? { text: scalarAt(node, 1) ?? '' } : {}),
    ...(start && scalarAt(start, 3) ? { angle: num(start, 3) } : {}),
    ...(strokeType && strokeType !== 'solid'
      ? { strokeType: strokeType as BoardGraphic['strokeType'] }
      : {}),
    ...(scalarAt(childList(node, 'fill') ?? node, 1) === 'solid' ? { filled: true } : {}),
    ...(locked ? { locked: true } : {}),
    ...textProps,
  };
}
