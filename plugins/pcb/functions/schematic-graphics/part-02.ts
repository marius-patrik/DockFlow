/** Part 2 of 2 — split from ../schematic-graphics.ts; entry re-exports all parts. */
import type { OutputFile } from '../manufacturing';
import { pdfFromDrawItems } from '../manufacturing-plots';
import type { Schematic } from '../schematic';
import type { GraphicOp, SchematicGraphic } from './part-01';
import { drawingSheetFrame, normalizePageSetup, pageDimensions } from './part-01';

export function applyGraphicOp(schematic: Schematic, op: GraphicOp): Schematic {
  const next: Schematic = { ...schematic, graphics: [...schematic.graphics] };
  if (op.type === 'add') next.graphics.push(op.graphic);
  else if (op.type === 'delete') next.graphics = next.graphics.filter((g) => g.uuid !== op.uuid);
  else if (op.type === 'update') {
    next.graphics = next.graphics.map((g) =>
      g.uuid === op.uuid
        ? ({ ...g, ...op.patch, uuid: g.uuid, kind: g.kind } as SchematicGraphic)
        : g,
    );
  } else if (op.type === 'move') {
    next.graphics = next.graphics.map((g) => {
      if (g.uuid !== op.uuid) return g;
      if (g.kind === 'polyline' || g.kind === 'bezier')
        return { ...g, points: g.points.map(([x, y]): [number, number] => [x + op.dx, y + op.dy]) };
      if (g.kind === 'arc')
        return {
          ...g,
          start: [g.start[0] + op.dx, g.start[1] + op.dy],
          mid: [g.mid[0] + op.dx, g.mid[1] + op.dy],
          end: [g.end[0] + op.dx, g.end[1] + op.dy],
        };
      if (
        g.kind === 'text' ||
        g.kind === 'text_box' ||
        g.kind === 'rectangle' ||
        g.kind === 'circle' ||
        g.kind === 'image' ||
        g.kind === 'table'
      )
        return { ...g, x: g.x + op.dx, y: g.y + op.dy };
      return g;
    });
  } else if (op.type === 'tableCell') {
    next.graphics = next.graphics.map((g) =>
      g.kind === 'table' && g.uuid === op.uuid
        ? { ...g, cells: g.cells.map((c, i) => (i === op.index ? { ...c, text: op.text } : c)) }
        : g,
    );
  } else if (op.type === 'pageSetup') {
    next.pageSetup = normalizePageSetup({
      ...schematic.pageSetup,
      ...op.setup,
      titleBlock: { ...schematic.pageSetup.titleBlock, ...op.setup.titleBlock },
    });
    next.paper = next.pageSetup.paper;
  }
  return next;
}

export function graphicHyperlinks(
  schematic: Schematic,
): Array<{ uuid: string; href: string; text: string }> {
  const links: Array<{ uuid: string; href: string; text: string }> = [];
  const scan = (uuid: string, text: string, href?: string) => {
    if (href) links.push({ uuid, href, text });
    for (const match of text.matchAll(/https?:\/\/[^\s)"]+/g)) {
      if (match[0] !== href) links.push({ uuid, href: match[0], text });
    }
  };
  for (const g of schematic.graphics) {
    if (g.kind === 'text' || g.kind === 'text_box') scan(g.uuid, g.text, g.href);
    if (g.kind === 'table') for (const cell of g.cells) scan(g.uuid, cell.text, cell.href);
  }
  for (const symbol of schematic.symbols) {
    if (symbol.datasheet && /^https?:\/\//.test(symbol.datasheet)) {
      links.push({ uuid: symbol.uuid, href: symbol.datasheet, text: symbol.reference });
    }
  }
  return links;
}

// --- Plot -------------------------------------------------------------------
export interface PlotSheetOptions {
  format: 'svg' | 'pdf' | 'dxf' | 'hpgl' | 'ps';
  colour?: boolean | undefined;
  scope?: 'sheet' | 'all' | undefined;
  scale?: number | undefined;
  frame?: boolean | undefined;
}
export interface Item {
  kind: 'line' | 'rect' | 'circle' | 'text' | 'polyline';
  points: Array<[number, number]>;
  width: number;
  color: string;
  text?: string | undefined;
  size?: number | undefined;
  filled?: boolean | undefined;
}
export const esc = (v: string) =>
  v
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
export const f3 = (v: number) => Number(v.toFixed(3)).toString();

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

export function plotSchematic(schematic: Schematic, options: PlotSheetOptions): OutputFile[] {
  const colour = options.colour !== false;
  const scale = Math.max(0.1, Math.min(10, options.scale ?? 1));
  const sheets: Array<[string, Schematic]> =
    options.scope === 'all'
      ? [['root', schematic], ...Object.entries(schematic.subsheets)]
      : [['root', schematic]];
  return sheets.map(([name, sheet]) => {
    const { width, height } = pageDimensions(sheet.pageSetup);
    const items = sheetItems(sheet, colour);
    const base = name.replace(/\.kicad_sch$/, '').replaceAll(/[^\w-]+/g, '_');
    if (options.format === 'svg') {
      const body = items
        .map((item) => {
          if (item.kind === 'text')
            return `<text x="${f3((item.points[0] ?? [0, 0])[0])}" y="${f3((item.points[0] ?? [0, 0])[1])}" font-size="${f3(item.size ?? 1.27)}" fill="${item.color}">${esc(item.text ?? '')}</text>`;
          if (item.kind === 'circle')
            return `<circle cx="${f3((item.points[0] ?? [0, 0])[0])}" cy="${f3((item.points[0] ?? [0, 0])[1])}" r="${f3(item.width)}" fill="${item.filled ? item.color : 'none'}" stroke="${item.color}" stroke-width="0.15"/>`;
          if (item.kind === 'rect')
            return `<rect x="${f3((item.points[0] ?? [0, 0])[0])}" y="${f3((item.points[0] ?? [0, 0])[1])}" width="${f3((item.points[1] ?? [0, 0])[0] - (item.points[0] ?? [0, 0])[0])}" height="${f3((item.points[1] ?? [0, 0])[1] - (item.points[0] ?? [0, 0])[1])}" fill="${item.filled ? item.color : 'none'}" stroke="${item.color}" stroke-width="${f3(item.width)}"/>`;
          return `<polyline points="${item.points.map(([x, y]) => `${f3(x)},${f3(y)}`).join(' ')}" fill="none" stroke="${item.color}" stroke-width="${f3(item.width)}"/>`;
        })
        .join('\n');
      return {
        filename: `${base}.svg`,
        content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f3(width)} ${f3(height)}" width="${f3(width * scale)}mm" height="${f3(height * scale)}mm">\n<title>Schematic ${esc(name)}</title>\n<rect width="${f3(width)}" height="${f3(height)}" fill="#ffffff"/>\n${body}\n</svg>\n`,
      };
    }
    if (options.format === 'pdf') {
      const content = pdfFromDrawItems(
        `Schematic ${name}`,
        width * scale,
        height * scale,
        (api) => {
          for (const item of items) {
            if (item.kind === 'text')
              api.text(
                (item.points[0] ?? [0, 0])[0] * scale,
                (item.points[0] ?? [0, 0])[1] * scale,
                (item.size ?? 1.27) * scale,
                item.text ?? '',
              );
            else if (item.kind === 'circle')
              api.circle(
                (item.points[0] ?? [0, 0])[0] * scale,
                (item.points[0] ?? [0, 0])[1] * scale,
                item.width * scale,
                item.filled ?? false,
              );
            else if (item.kind === 'rect')
              api.rect(
                (item.points[0] ?? [0, 0])[0] * scale,
                (item.points[0] ?? [0, 0])[1] * scale,
                ((item.points[1] ?? [0, 0])[0] - (item.points[0] ?? [0, 0])[0]) * scale,
                ((item.points[1] ?? [0, 0])[1] - (item.points[0] ?? [0, 0])[1]) * scale,
                item.filled ?? false,
              );
            else
              for (let i = 1; i < item.points.length; i++)
                api.line(
                  (item.points[i - 1] ?? [0, 0])[0] * scale,
                  (item.points[i - 1] ?? [0, 0])[1] * scale,
                  (item.points[i] ?? [0, 0])[0] * scale,
                  (item.points[i] ?? [0, 0])[1] * scale,
                  item.width * scale,
                );
          }
        },
      );
      return { filename: `${base}.pdf`, content };
    }
    if (options.format === 'dxf') {
      const lines = ['0', 'SECTION', '2', 'ENTITIES'];
      for (const item of items) {
        if (item.kind === 'text')
          lines.push(
            '0',
            'TEXT',
            '8',
            'SCHEMATIC',
            '10',
            f3((item.points[0] ?? [0, 0])[0] * scale),
            '20',
            f3(-(item.points[0] ?? [0, 0])[1] * scale),
            '40',
            f3((item.size ?? 1.27) * scale),
            '1',
            item.text ?? '',
          );
        else if (item.kind === 'circle')
          lines.push(
            '0',
            'CIRCLE',
            '8',
            'SCHEMATIC',
            '10',
            f3((item.points[0] ?? [0, 0])[0] * scale),
            '20',
            f3(-(item.points[0] ?? [0, 0])[1] * scale),
            '40',
            f3(item.width * scale),
          );
        else {
          const pts =
            item.kind === 'rect'
              ? ([
                  item.points[0],
                  [(item.points[1] ?? [0, 0])[0], (item.points[0] ?? [0, 0])[1]],
                  item.points[1],
                  [(item.points[0] ?? [0, 0])[0], (item.points[1] ?? [0, 0])[1]],
                  item.points[0],
                ] as Array<[number, number]>)
              : item.points;
          for (let i = 1; i < pts.length; i++)
            lines.push(
              '0',
              'LINE',
              '8',
              'SCHEMATIC',
              '10',
              f3((pts[i - 1] ?? [0, 0])[0] * scale),
              '20',
              f3(-(pts[i - 1] ?? [0, 0])[1] * scale),
              '11',
              f3((pts[i] ?? [0, 0])[0] * scale),
              '21',
              f3(-(pts[i] ?? [0, 0])[1] * scale),
            );
        }
      }
      lines.push('0', 'ENDSEC', '0', 'EOF', '');
      return { filename: `${base}.dxf`, content: lines.join('\n') };
    }
    if (options.format === 'hpgl') {
      const u = (v: number) => Math.round(v * scale * 40);
      const lines = ['IN;', 'SP1;'];
      for (const item of items) {
        if (item.kind === 'text')
          lines.push(
            `PU${u((item.points[0] ?? [0, 0])[0])},${u(height - (item.points[0] ?? [0, 0])[1])};LB${(item.text ?? '').replaceAll(';', ',')}\x03`,
          );
        else if (item.kind === 'circle')
          lines.push(
            `PU${u((item.points[0] ?? [0, 0])[0])},${u(height - (item.points[0] ?? [0, 0])[1])};CI${u(item.width)};`,
          );
        else {
          const pts =
            item.kind === 'rect'
              ? ([
                  item.points[0],
                  [(item.points[1] ?? [0, 0])[0], (item.points[0] ?? [0, 0])[1]],
                  item.points[1],
                  [(item.points[0] ?? [0, 0])[0], (item.points[1] ?? [0, 0])[1]],
                  item.points[0],
                ] as Array<[number, number]>)
              : item.points;
          if (pts.length)
            lines.push(
              `PU${u((pts[0] ?? [0, 0])[0])},${u(height - (pts[0] ?? [0, 0])[1])};PD${pts
                .slice(1)
                .map(([x, y]) => `${u(x)},${u(height - y)}`)
                .join(',')};PU;`,
            );
        }
      }
      lines.push('SP0;', '');
      return { filename: `${base}.hpgl`, content: lines.join('\n') };
    }
    const pt = 72 / 25.4;
    const lines = ['%!PS-Adobe-3.0', `%%Title: Schematic ${name}`, '0 setgray'];
    for (const item of items) {
      if (item.kind === 'text')
        lines.push(
          `/Helvetica findfont ${f3((item.size ?? 1.27) * scale * pt)} scalefont setfont`,
          `${f3((item.points[0] ?? [0, 0])[0] * scale * pt)} ${f3((height - (item.points[0] ?? [0, 0])[1]) * scale * pt)} moveto (${(item.text ?? '').replaceAll(/[()\\]/g, '')}) show`,
        );
      else if (item.kind === 'circle')
        lines.push(
          'newpath',
          `${f3((item.points[0] ?? [0, 0])[0] * scale * pt)} ${f3((height - (item.points[0] ?? [0, 0])[1]) * scale * pt)} ${f3(item.width * scale * pt)} 0 360 arc`,
          item.filled ? 'fill' : 'stroke',
        );
      else {
        const pts =
          item.kind === 'rect'
            ? ([
                item.points[0],
                [(item.points[1] ?? [0, 0])[0], (item.points[0] ?? [0, 0])[1]],
                item.points[1],
                [(item.points[0] ?? [0, 0])[0], (item.points[1] ?? [0, 0])[1]],
              ] as Array<[number, number]>)
            : item.points;
        if (pts.length)
          lines.push(
            'newpath',
            ...pts.map(
              ([x, y], i) =>
                `${f3(x * scale * pt)} ${f3((height - y) * scale * pt)} ${i === 0 ? 'moveto' : 'lineto'}`,
            ),
            ...(item.kind === 'rect' ? ['closepath'] : []),
            'stroke',
          );
      }
    }
    lines.push('showpage', '%%EOF', '');
    return { filename: `${base}.ps`, content: lines.join('\n') };
  });
}
