import type { BoardGraphic, BoardGraphicKind } from '@dockflow/lib/pcb/board';
import { barcodeModules } from '@dockflow/lib/pcb/board-graphics/barcode-modules';
import { KINDS } from '@dockflow/lib/pcb/board-graphics/board-graphics-types';
import { clamp } from '@dockflow/lib/pcb/board-graphics/clamp';
import { normalizeDimension } from '@dockflow/lib/pcb/board-graphics/normalize-dimension';
import { point } from '@dockflow/lib/pcb/board-graphics/point';
import { newUuid } from '@dockflow/lib/pcb/schematic';

/** Junk-tolerant graphic normalisation; defaults reproduce a silk line. */
export function normalizeGraphic(input: unknown): BoardGraphic {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const kind = KINDS.includes(raw.kind as BoardGraphicKind)
    ? (raw.kind as BoardGraphicKind)
    : 'line';
  const graphic: BoardGraphic = {
    uuid: typeof raw.uuid === 'string' && raw.uuid ? raw.uuid.slice(0, 64) : newUuid(),
    kind,
    layer: typeof raw.layer === 'string' && raw.layer ? raw.layer.slice(0, 20) : 'F.SilkS',
    start: point(raw.start),
    end: point(raw.end),
    width: clamp(Number(raw.width) || 0.1, 0, 10),
  };
  if (Array.isArray(raw.polygon)) graphic.polygon = raw.polygon.slice(0, 10000).map(point);
  if (raw.filled === true) graphic.filled = true;
  if (typeof raw.netId === 'number') graphic.netId = raw.netId;
  if (typeof raw.text === 'string') graphic.text = raw.text.slice(0, 500);
  if (raw.mid) graphic.mid = point(raw.mid);
  if (typeof raw.angle === 'number') graphic.angle = clamp(raw.angle, -360, 360);
  if (['solid', 'dash', 'dot', 'dash_dot', 'dash_dot_dot'].includes(String(raw.strokeType)))
    graphic.strokeType = raw.strokeType as BoardGraphic['strokeType'];
  if (typeof raw.fontSize === 'number') graphic.fontSize = clamp(raw.fontSize, 0.1, 100);
  if (typeof raw.thickness === 'number') graphic.thickness = clamp(raw.thickness, 0, 10);
  if (raw.bold === true) graphic.bold = true;
  if (raw.italic === true) graphic.italic = true;
  if (['left', 'center', 'right'].includes(String(raw.justify)))
    graphic.justify = raw.justify as BoardGraphic['justify'];
  if (raw.mirrored === true) graphic.mirrored = true;
  if (kind === 'dimension') graphic.dimension = normalizeDimension(raw.dimension);
  if (kind === 'barcode') {
    const barcode = (raw.barcode ?? {}) as Record<string, unknown>;
    const format = ['qr', 'code39', 'ean13'].includes(String(barcode.format))
      ? (barcode.format as 'qr' | 'code39' | 'ean13')
      : 'code39';
    const content = String(barcode.content ?? '').slice(0, 500);
    graphic.barcode = {
      format,
      content,
      showText: barcode.showText !== false,
      modules: Array.isArray(barcode.modules)
        ? barcode.modules.slice(0, 500).map((row) => String(row).slice(0, 500))
        : barcodeModules(format, content),
    };
  }
  if (kind === 'image') {
    const image = (raw.image ?? {}) as Record<string, unknown>;
    graphic.image = {
      dataUrl: String(image.dataUrl ?? '').slice(0, 2_000_000),
      opacity: clamp(Number(image.opacity) || 0.6, 0.05, 1),
    };
  }
  if (kind === 'table') {
    const table = (raw.table ?? {}) as Record<string, unknown>;
    const rows = Array.isArray(table.rows)
      ? table.rows
          .slice(0, 200)
          .map((row) =>
            Array.isArray(row) ? row.slice(0, 50).map((cell) => String(cell).slice(0, 200)) : [],
          )
      : [['']];
    graphic.table = {
      rows,
      columnWidths: Array.isArray(table.columnWidths)
        ? table.columnWidths.slice(0, 50).map((w) => clamp(Number(w) || 20, 1, 500))
        : (rows[0] ?? ['']).map(() => 20),
      rowHeight: clamp(Number(table.rowHeight) || 5, 1, 100),
    };
  }
  return graphic;
}
