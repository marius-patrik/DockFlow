import { atom } from '@dockflow/lib/pcb/atom';
import { formatNumber } from '@dockflow/lib/pcb/format-number';
import { list } from '@dockflow/lib/pcb/list';
import { effectsNode } from '@dockflow/lib/pcb/schematic-graphics/effects-node';
import { fillNode } from '@dockflow/lib/pcb/schematic-graphics/fill-node';
import type { SchematicGraphic } from '@dockflow/lib/pcb/schematic-graphics/schematic-graphics-types';
import { strokeNode } from '@dockflow/lib/pcb/schematic-graphics/stroke-node';
import { xy } from '@dockflow/lib/pcb/schematic-graphics/xy';
import type { SList } from '@dockflow/lib/pcb/sexpr';
import { str } from '@dockflow/lib/pcb/str';

export function graphicToSexpr(g: SchematicGraphic): SList {
  const uuid = list(atom('uuid'), str(g.uuid));
  if (g.kind === 'text' || g.kind === 'text_box') {
    return list(
      atom(g.kind),
      str(g.text),
      list(atom('at'), atom(formatNumber(g.x)), atom(formatNumber(g.y)), atom(g.angle ?? 0)),
      ...(g.kind === 'text_box'
        ? [
            list(atom('size'), atom(formatNumber(g.width)), atom(formatNumber(g.height))),
            strokeNode(g.stroke),
            fillNode(g.fill),
          ]
        : []),
      ...(g.href ? [list(atom('href'), str(g.href))] : []),
      effectsNode(g),
      uuid,
    );
  }
  if (g.kind === 'polyline' || g.kind === 'bezier') {
    return list(
      atom(g.kind),
      list(atom('pts'), ...g.points.map(xy)),
      strokeNode(g.stroke),
      fillNode(g.fill),
      uuid,
    );
  }
  if (g.kind === 'rectangle') {
    return list(
      atom('rectangle'),
      list(atom('start'), atom(formatNumber(g.x)), atom(formatNumber(g.y))),
      list(atom('end'), atom(formatNumber(g.x + g.width)), atom(formatNumber(g.y + g.height))),
      strokeNode(g.stroke),
      fillNode(g.fill),
      uuid,
    );
  }
  if (g.kind === 'circle') {
    return list(
      atom('circle'),
      list(atom('center'), atom(formatNumber(g.x)), atom(formatNumber(g.y))),
      list(atom('radius'), atom(formatNumber(g.radius))),
      strokeNode(g.stroke),
      fillNode(g.fill),
      uuid,
    );
  }
  if (g.kind === 'arc') {
    const p = (h: string, v: [number, number]) =>
      list(atom(h), atom(formatNumber(v[0])), atom(formatNumber(v[1])));
    return list(
      atom('arc'),
      p('start', g.start),
      p('mid', g.mid),
      p('end', g.end),
      strokeNode(g.stroke),
      fillNode(g.fill),
      uuid,
    );
  }
  if (g.kind === 'image') {
    return list(
      atom('image'),
      list(atom('at'), atom(formatNumber(g.x)), atom(formatNumber(g.y))),
      list(atom('scale'), atom(formatNumber(g.scale))),
      ...(g.widthPx
        ? [list(atom('width_px'), atom(g.widthPx)), list(atom('height_px'), atom(g.heightPx))]
        : []),
      ...(g.opacity !== undefined && g.opacity < 1
        ? [list(atom('opacity'), atom(formatNumber(g.opacity)))]
        : []),
      uuid,
      list(atom('data'), str(g.data)),
    );
  }
  if (g.kind !== 'table') return list(atom(g.kind), uuid);
  return list(
    atom('table'),
    list(atom('column_count'), atom(g.columnWidths.length)),
    list(atom('at'), atom(formatNumber(g.x)), atom(formatNumber(g.y))),
    strokeNode(g.stroke),
    list(atom('column_widths'), ...g.columnWidths.map((w) => atom(formatNumber(w)))),
    list(atom('row_heights'), ...g.rowHeights.map((h) => atom(formatNumber(h)))),
    list(
      atom('cells'),
      ...g.cells.map((cell) =>
        list(
          atom('table_cell'),
          str(cell.text),
          ...(cell.colSpan || cell.rowSpan
            ? [list(atom('span'), atom(cell.colSpan ?? 1), atom(cell.rowSpan ?? 1))]
            : []),
          ...(cell.href ? [list(atom('href'), str(cell.href))] : []),
          effectsNode(cell.style ?? {}),
        ),
      ),
    ),
    uuid,
  );
}
