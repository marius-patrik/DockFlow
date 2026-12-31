import type { Schematic } from '@dockflow/lib/pcb/schematic';
import { drawingSheetFrame } from '@dockflow/lib/pcb/schematic-graphics/drawing-sheet-frame';
import type { Item } from '@dockflow/lib/pcb/schematic-graphics/plot-sheet-options';

export function sheetItems(schematic: Schematic, colour: boolean): Item[] {
  const c = (hex: string) => (colour ? hex : '#000000');
  const items: Item[] = [];
  const frame = drawingSheetFrame(schematic.pageSetup);
  const p = frame.printable;
  items.push({
    kind: 'rect',
    points: [
      [p.x, p.y],
      [p.x + p.width, p.y + p.height],
    ],
    width: 0.25,
    color: c('#840000'),
  });
  for (let i = 1; i < frame.zonesX; i++) {
    const x = p.x + (p.width / frame.zonesX) * i;
    items.push({
      kind: 'line',
      points: [
        [x, p.y],
        [x, p.y + 3],
      ],
      width: 0.15,
      color: c('#840000'),
    });
  }
  frame.zoneLabelsX.forEach((label, i) => {
    items.push({
      kind: 'text',
      points: [[p.x + (p.width / frame.zonesX) * (i + 0.5), p.y + 2.5]],
      width: 0,
      color: c('#840000'),
      text: label,
      size: 2,
    });
  });
  const tb = frame.titleBlock;
  items.push({
    kind: 'rect',
    points: [
      [tb.x, tb.y],
      [tb.x + tb.width, tb.y + tb.height],
    ],
    width: 0.25,
    color: c('#840000'),
  });
  for (const row of tb.rows) {
    items.push({
      kind: 'line',
      points: [
        [row.x, row.y],
        [row.x + row.width, row.y],
      ],
      width: 0.12,
      color: c('#840000'),
    });
    items.push({
      kind: 'text',
      points: [[row.x + 2, row.y + row.height - 1.5]],
      width: 0,
      color: c('#000000'),
      text: `${row.label}: ${row.value}`,
      size: 2.2,
    });
  }
  for (const wire of schematic.wires) {
    items.push({
      kind: 'polyline',
      points: wire.points,
      width: wire.width || 0.15,
      color: c(wire.color ?? '#008000'),
    });
  }
  for (const symbol of schematic.symbols) {
    items.push({
      kind: 'rect',
      points: [
        [symbol.x - 5, symbol.y - 5],
        [symbol.x + 5, symbol.y + 5],
      ],
      width: 0.2,
      color: c('#840000'),
    });
    items.push({
      kind: 'text',
      points: [[symbol.x + 6, symbol.y - 1]],
      width: 0,
      color: c('#0000c8'),
      text: symbol.reference,
      size: 2.5,
    });
    items.push({
      kind: 'text',
      points: [[symbol.x + 6, symbol.y + 2.5]],
      width: 0,
      color: c('#008484'),
      text: symbol.value,
      size: 2.5,
    });
  }
  for (const label of schematic.labels) {
    items.push({
      kind: 'text',
      points: [[label.x, label.y - 0.5]],
      width: 0,
      color: c(label.color ?? '#000000'),
      text: label.text,
      size: label.fontSize ?? 1.27,
    });
  }
  for (const j of schematic.junctions)
    items.push({
      kind: 'circle',
      points: [[j.x, j.y]],
      width: 0.6,
      color: c('#008000'),
      filled: true,
    });
  for (const g of schematic.graphics) {
    const stroke = 'stroke' in g ? g.stroke : undefined;
    const color = c(stroke?.color ?? ('color' in g && g.color ? g.color : '#000000'));
    const width = stroke?.width || 0.15;
    if (g.kind === 'text')
      items.push({
        kind: 'text',
        points: [[g.x, g.y]],
        width: 0,
        color,
        text: g.text,
        size: g.fontSize ?? 1.27,
      });
    else if (g.kind === 'text_box') {
      items.push({
        kind: 'rect',
        points: [
          [g.x, g.y],
          [g.x + g.width, g.y + g.height],
        ],
        width,
        color,
      });
      g.text.split('\n').forEach((line, i) => {
        items.push({
          kind: 'text',
          points: [[g.x + 1, g.y + 3 + i * ((g.fontSize ?? 1.27) * 1.4)]],
          width: 0,
          color,
          text: line,
          size: g.fontSize ?? 1.27,
        });
      });
    } else if (g.kind === 'polyline' || g.kind === 'bezier')
      items.push({ kind: 'polyline', points: g.points, width, color });
    else if (g.kind === 'rectangle')
      items.push({
        kind: 'rect',
        points: [
          [g.x, g.y],
          [g.x + g.width, g.y + g.height],
        ],
        width,
        color,
        filled: g.fill?.type === 'color' || g.fill?.type === 'background',
      });
    else if (g.kind === 'circle')
      items.push({
        kind: 'circle',
        points: [[g.x, g.y]],
        width: g.radius,
        color,
        filled: g.fill?.type === 'color',
      });
    else if (g.kind === 'arc')
      items.push({ kind: 'polyline', points: [g.start, g.mid, g.end], width, color });
    else if (g.kind === 'image')
      items.push({
        kind: 'rect',
        points: [
          [g.x, g.y],
          [
            g.x + Math.max(g.widthPx * g.scale * 0.0254, 10),
            g.y + Math.max(g.heightPx * g.scale * 0.0254, 10),
          ],
        ],
        width: 0.15,
        color,
      });
    else if (g.kind === 'table') {
      const totalW = g.columnWidths.reduce((a, b) => a + b, 0);
      const totalH = g.rowHeights.reduce((a, b) => a + b, 0);
      items.push({
        kind: 'rect',
        points: [
          [g.x, g.y],
          [g.x + totalW, g.y + totalH],
        ],
        width,
        color,
      });
      let cx = g.x;
      for (const w of g.columnWidths.slice(0, -1)) {
        cx += w;
        items.push({
          kind: 'line',
          points: [
            [cx, g.y],
            [cx, g.y + totalH],
          ],
          width,
          color,
        });
      }
      let cy = g.y;
      for (const h of g.rowHeights.slice(0, -1)) {
        cy += h;
        items.push({
          kind: 'line',
          points: [
            [g.x, cy],
            [g.x + totalW, cy],
          ],
          width,
          color,
        });
      }
      const cols = Math.max(g.columnWidths.length, 1);
      g.cells.forEach((cell, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cellX = g.x + g.columnWidths.slice(0, col).reduce((a, b) => a + b, 0);
        const cellY = g.y + g.rowHeights.slice(0, row).reduce((a, b) => a + b, 0);
        items.push({
          kind: 'text',
          points: [[cellX + 1, cellY + (g.rowHeights[row] ?? 5) - 1.5]],
          width: 0,
          color,
          text: cell.text,
          size: cell.style?.fontSize ?? 1.27,
        });
      });
    }
  }
  return items;
}
