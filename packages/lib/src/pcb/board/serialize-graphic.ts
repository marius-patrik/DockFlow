import { atom } from '@dockflow/lib/pcb/atom';
import type { BoardGraphic } from '@dockflow/lib/pcb/board/board-types';
import { f } from '@dockflow/lib/pcb/board/known-heads';
import { list } from '@dockflow/lib/pcb/list';
import { newUuid } from '@dockflow/lib/pcb/schematic';
import type { SExpr } from '@dockflow/lib/pcb/sexpr';
import { str } from '@dockflow/lib/pcb/str';

/** Serialise one graphic/dimension/image/table (slice 25). Barcodes expand
 * to their filled module polygons + caption so any KiCad plots them. */
export function serializeGraphic(graphic: BoardGraphic): SExpr[] {
  const stroke = list(
    atom('stroke'),
    list(atom('width'), atom(f(graphic.width))),
    list(atom('type'), atom(graphic.strokeType ?? 'solid')),
  );
  const effects = list(
    atom('effects'),
    list(
      atom('font'),
      list(atom('size'), atom(f(graphic.fontSize ?? 1)), atom(f(graphic.fontSize ?? 1))),
      list(atom('thickness'), atom(f(graphic.thickness ?? 0.15))),
      ...(graphic.bold ? [list(atom('bold'), atom('yes'))] : []),
      ...(graphic.italic ? [list(atom('italic'), atom('yes'))] : []),
    ),
    ...(graphic.justify || graphic.mirrored
      ? [
          list(
            atom('justify'),
            ...(graphic.justify ? [atom(graphic.justify)] : []),
            ...(graphic.mirrored ? [atom('mirror')] : []),
          ),
        ]
      : []),
  );
  const layerUuid = [
    ...(graphic.locked ? [atom('locked')] : []),
    list(atom('layer'), str(graphic.layer)),
    list(atom('uuid'), str(graphic.uuid)),
  ];
  const xy = (name: string, point: [number, number]) =>
    list(atom(name), atom(f(point[0])), atom(f(point[1])));
  if (graphic.kind === 'barcode' && graphic.barcode?.modules) {
    const rows = graphic.barcode.modules;
    const moduleW = (graphic.end[0] - graphic.start[0]) / Math.max(1, rows[0]?.length ?? 1);
    const moduleH = (graphic.end[1] - graphic.start[1]) / Math.max(1, rows.length);
    const rects: SExpr[] = [];
    rows.forEach((row, y) => {
      let runStart = -1;
      for (let x = 0; x <= row.length; x += 1) {
        if (row[x] === '1' && runStart < 0) runStart = x;
        if (row[x] !== '1' && runStart >= 0) {
          const x1 = graphic.start[0] + runStart * moduleW;
          const x2 = graphic.start[0] + x * moduleW;
          const y1 = graphic.start[1] + y * moduleH;
          const y2 = y1 + moduleH;
          rects.push(
            list(
              atom('gr_poly'),
              list(
                atom('pts'),
                xy('xy', [x1, y1]),
                xy('xy', [x2, y1]),
                xy('xy', [x2, y2]),
                xy('xy', [x1, y2]),
              ),
              list(atom('stroke'), list(atom('width'), atom(0)), list(atom('type'), atom('solid'))),
              list(atom('fill'), atom('solid')),
              list(atom('layer'), str(graphic.layer)),
              list(atom('uuid'), str(newUuid())),
            ),
          );
          runStart = -1;
        }
      }
    });
    if (graphic.barcode.showText)
      rects.push(
        list(
          atom('gr_text'),
          str(graphic.barcode.content),
          list(
            atom('at'),
            atom(f((graphic.start[0] + graphic.end[0]) / 2)),
            atom(f(graphic.end[1] + 1.5)),
            atom(0),
          ),
          ...layerUuid,
          effects,
        ),
      );
    return rects;
  }
  if (graphic.kind === 'dimension' && graphic.dimension) {
    const d = graphic.dimension;
    return [
      list(
        atom('dimension'),
        list(atom('type'), atom(d.kind)),
        list(atom('layer'), str(graphic.layer)),
        list(atom('uuid'), str(graphic.uuid)),
        list(
          atom('pts'),
          xy('xy', graphic.start),
          xy('xy', graphic.end),
          ...(d.third ? [xy('xy', d.third)] : []),
        ),
        list(atom('height'), atom(f(d.height))),
        ...(d.axis === 'y' ? [list(atom('orientation'), atom('vertical'))] : []),
        list(
          atom('format'),
          list(atom('units'), atom(d.units)),
          list(atom('precision'), atom(d.precision)),
          ...(d.prefix ? [list(atom('prefix'), str(d.prefix))] : []),
          ...(d.suffix ? [list(atom('suffix'), str(d.suffix))] : []),
        ),
        list(
          atom('style'),
          list(atom('thickness'), atom(f(graphic.width))),
          list(atom('arrow_length'), atom(f(d.arrowLength))),
          list(atom('text_position'), atom(d.textPosition)),
        ),
        effects,
      ),
    ];
  }
  if (graphic.kind === 'image' && graphic.image) {
    return [
      list(
        atom('image'),
        xy('at', graphic.start),
        list(atom('scale'), atom(f(Math.max(0.01, (graphic.end[0] - graphic.start[0]) / 20)))),
        list(atom('opacity'), atom(f(graphic.image.opacity))),
        ...layerUuid,
        list(atom('data'), str(graphic.image.dataUrl)),
      ),
    ];
  }
  if (graphic.kind === 'table' && graphic.table) {
    const t = graphic.table;
    return [
      list(
        atom('table'),
        xy('at', graphic.start),
        xy('end', graphic.end),
        list(atom('column_count'), atom(t.rows[0]?.length ?? 1)),
        list(atom('column_widths'), ...t.columnWidths.map((w) => atom(f(w)))),
        list(atom('row_height'), atom(f(t.rowHeight))),
        stroke,
        ...layerUuid,
        list(
          atom('cells'),
          ...t.rows.flatMap((row) =>
            row.map((cell) => list(atom('table_cell'), str(cell), effects)),
          ),
        ),
      ),
    ];
  }
  if (graphic.kind === 'polygon') {
    return [
      list(
        atom('gr_poly'),
        list(atom('pts'), ...(graphic.polygon ?? []).map((point) => xy('xy', point))),
        stroke,
        list(atom('fill'), atom(graphic.filled ? 'solid' : 'none')),
        ...layerUuid,
      ),
    ];
  }
  if (graphic.kind === 'text' || graphic.kind === 'textbox') {
    return [
      list(
        atom(graphic.kind === 'textbox' ? 'gr_text_box' : 'gr_text'),
        str(graphic.text ?? ''),
        graphic.kind === 'textbox'
          ? list(atom('start'), atom(f(graphic.start[0])), atom(f(graphic.start[1])))
          : list(
              atom('at'),
              atom(f(graphic.start[0])),
              atom(f(graphic.start[1])),
              atom(f(graphic.angle ?? 0)),
            ),
        ...(graphic.kind === 'textbox' ? [xy('end', graphic.end), stroke] : []),
        ...layerUuid,
        effects,
      ),
    ];
  }
  const head =
    graphic.kind === 'rect'
      ? 'gr_rect'
      : graphic.kind === 'circle'
        ? 'gr_circle'
        : graphic.kind === 'arc'
          ? 'gr_arc'
          : 'gr_line';
  return [
    list(
      atom(head),
      xy(graphic.kind === 'circle' ? 'center' : 'start', graphic.start),
      ...(graphic.kind === 'arc' ? [xy('mid', graphic.mid ?? graphic.end)] : []),
      xy('end', graphic.end),
      stroke,
      list(atom('fill'), atom(graphic.filled ? 'solid' : 'none')),
      ...layerUuid,
    ),
  ];
}
