/**
 * Per-layer vector plots + assembly/fabrication drawings (slice 15):
 * SVG/DXF/HPGL/PostScript/PDF layer plots with scale/mirror/colour, and
 * assembly (per side, DNP-aware) + fabrication (dimensions, stackup,
 * drill table) drawings. Pure functions over the board model.
 */
import { type Board, LAYER_COLOURS, padPosition } from './board';
import { expandGraphicForPlot } from './board-graphics';
import { boardBounds, type OutputFile } from './manufacturing';

const esc = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const f3 = (value: number) => Number(value.toFixed(3)).toString();

// --- Vector layer plots -------------------------------------------------------
export interface PlotOptions {
  scale?: number | undefined;
  mirror?: boolean | undefined;
  colour?: boolean | undefined;
  side?: 'top' | 'bottom' | undefined;
}
interface DrawItem {
  kind: 'line' | 'rect' | 'circle' | 'text' | 'polygon';
  points: Array<[number, number]>;
  width: number;
  text?: string | undefined;
  filled?: boolean | undefined;
}
function layerItems(board: Board, layer: string): DrawItem[] {
  const items: DrawItem[] = [];
  const side = layer.startsWith('B.') ? 'B.Cu' : 'F.Cu';
  for (const fp of board.footprints) {
    for (const pad of fp.pads) {
      const onLayer = layer.endsWith('.Cu')
        ? pad.type === 'thru_hole' || fp.layer === layer
        : fp.layer === side && pad.layers.includes(layer);
      if (!onLayer) continue;
      const [x, y] = padPosition(fp, pad);
      items.push(
        pad.shape === 'circle'
          ? { kind: 'circle', points: [[x, y]], width: pad.width, filled: true }
          : {
              kind: 'rect',
              points: [
                [x - pad.width / 2, y - pad.height / 2],
                [x + pad.width / 2, y + pad.height / 2],
              ],
              width: 0.05,
              filled: true,
            },
      );
    }
  }
  if (layer.endsWith('.Cu')) {
    for (const track of board.tracks.filter((t) => t.layer === layer)) {
      items.push({ kind: 'line', points: [track.start, track.end], width: track.width });
    }
    for (const via of board.vias) {
      items.push({ kind: 'circle', points: [[via.x, via.y]], width: via.size, filled: true });
    }
    for (const zone of board.zones) {
      const filled = (zone.filledPolygons ?? []).filter((entry) => entry.layer === layer);
      if (filled.length)
        for (const entry of filled)
          items.push({ kind: 'polygon', points: entry.polygon, width: 0.05, filled: true });
      else if ((zone.layers ?? [zone.layer]).includes(layer) && !zone.keepout?.copperPour)
        items.push({ kind: 'polygon', points: zone.polygon, width: 0.05, filled: true });
    }
  }
  for (const graphic of board.graphics
    .filter((g) => g.layer === layer)
    .flatMap(expandGraphicForPlot)) {
    if (graphic.kind === 'polygon' && graphic.polygon?.length) {
      items.push({
        kind: 'polygon',
        points: graphic.polygon,
        width: graphic.width,
        filled: graphic.filled,
      });
    } else if (graphic.kind === 'text') {
      items.push({
        kind: 'text',
        points: [graphic.start],
        width: graphic.width,
        text: graphic.text,
      });
    } else if (graphic.kind === 'circle') {
      items.push({
        kind: 'circle',
        points: [graphic.start],
        width: Math.abs(graphic.end[0] - graphic.start[0]) * 2,
      });
    } else {
      items.push({
        kind: graphic.kind as DrawItem['kind'],
        points: [graphic.start, graphic.end],
        width: graphic.width,
      });
    }
  }
  return items;
}
const transform = (board: Board, options: PlotOptions) => {
  const bounds = boardBounds(board);
  const scale = options.scale ?? 1;
  return {
    bounds,
    scale,
    x: (value: number) =>
      (options.mirror ? bounds.minX + bounds.width - (value - bounds.minX) : value) * scale,
    y: (value: number) => value * scale,
  };
};

export function plotLayerSvg(board: Board, layer: string, options: PlotOptions = {}): OutputFile {
  const t = transform(board, options);
  const colour = options.colour === false ? '#000000' : (LAYER_COLOURS[layer] ?? '#333333');
  const body = layerItems(board, layer)
    .map((item) => {
      if (item.kind === 'line') {
        const [a, b] = item.points as [[number, number], [number, number]];
        return `<line x1="${f3(t.x(a[0]))}" y1="${f3(t.y(a[1]))}" x2="${f3(t.x(b[0]))}" y2="${f3(t.y(b[1]))}" stroke="${colour}" stroke-width="${f3(item.width * t.scale)}" stroke-linecap="round"/>`;
      }
      if (item.kind === 'rect') {
        const [a, b] = item.points as [[number, number], [number, number]];
        return `<rect x="${f3(Math.min(t.x(a[0]), t.x(b[0])))}" y="${f3(t.y(a[1]))}" width="${f3(Math.abs(b[0] - a[0]) * t.scale)}" height="${f3(Math.abs(b[1] - a[1]) * t.scale)}" fill="${colour}"/>`;
      }
      if (item.kind === 'circle') {
        const [c] = item.points as [[number, number]];
        return `<circle cx="${f3(t.x(c[0]))}" cy="${f3(t.y(c[1]))}" r="${f3((item.width / 2) * t.scale)}" fill="${item.filled ? colour : 'none'}" stroke="${colour}" stroke-width="0.1"/>`;
      }
      if (item.kind === 'polygon') {
        const pts = item.points.map(([x, y]) => `${f3(t.x(x))},${f3(t.y(y))}`).join(' ');
        return `<polygon points="${pts}" fill="${colour}" fill-opacity="0.6"/>`;
      }
      const [p] = item.points as [[number, number]];
      return `<text x="${f3(t.x(p[0]))}" y="${f3(t.y(p[1]))}" font-size="1.5" fill="${colour}">${esc(item.text ?? '')}</text>`;
    })
    .join('\n');
  const w = Math.max(t.bounds.width * t.scale, 1);
  const h = Math.max(t.bounds.height * t.scale, 1);
  return {
    filename: `${layer.replaceAll('.', '_')}.svg`,
    content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f3(t.bounds.minX * t.scale)} ${f3(t.bounds.minY * t.scale)} ${f3(w)} ${f3(h)}" width="${f3(w)}mm" height="${f3(h)}mm">\n<title>${esc(layer)}</title>\n${body}\n</svg>\n`,
  };
}

export function plotLayerDxf(board: Board, layer: string, options: PlotOptions = {}): OutputFile {
  const t = transform(board, options);
  const lines = ['0', 'SECTION', '2', 'ENTITIES'];
  for (const item of layerItems(board, layer)) {
    if (item.kind === 'line' || item.kind === 'rect') {
      const [a, b] = item.points as [[number, number], [number, number]];
      const corners: Array<[[number, number], [number, number]]> =
        item.kind === 'line'
          ? [[a, b]]
          : [
              [a, [b[0], a[1]]],
              [[b[0], a[1]], b],
              [b, [a[0], b[1]]],
              [[a[0], b[1]], a],
            ];
      for (const [p, q] of corners) {
        lines.push(
          '0',
          'LINE',
          '8',
          layer,
          '10',
          f3(t.x(p[0])),
          '20',
          f3(-t.y(p[1])),
          '11',
          f3(t.x(q[0])),
          '21',
          f3(-t.y(q[1])),
        );
      }
    } else if (item.kind === 'circle') {
      const [c] = item.points as [[number, number]];
      lines.push(
        '0',
        'CIRCLE',
        '8',
        layer,
        '10',
        f3(t.x(c[0])),
        '20',
        f3(-t.y(c[1])),
        '40',
        f3((item.width / 2) * t.scale),
      );
    } else if (item.kind === 'text') {
      const [p] = item.points as [[number, number]];
      lines.push(
        '0',
        'TEXT',
        '8',
        layer,
        '10',
        f3(t.x(p[0])),
        '20',
        f3(-t.y(p[1])),
        '40',
        '1.5',
        '1',
        item.text ?? '',
      );
    }
  }
  lines.push('0', 'ENDSEC', '0', 'EOF', '');
  return { filename: `${layer.replaceAll('.', '_')}.dxf`, content: lines.join('\n') };
}

export function plotLayerHpgl(board: Board, layer: string, options: PlotOptions = {}): OutputFile {
  const t = transform(board, options);
  const unit = 40 * t.scale; // HPGL plotter units per mm
  const commands = ['IN;', 'SP1;'];
  for (const item of layerItems(board, layer)) {
    if (item.kind === 'line') {
      const [a, b] = item.points as [[number, number], [number, number]];
      commands.push(`PU${Math.round(t.x(a[0]) * unit)},${Math.round(-t.y(a[1]) * unit)};`);
      commands.push(`PD${Math.round(t.x(b[0]) * unit)},${Math.round(-t.y(b[1]) * unit)};`);
    } else if (item.kind === 'circle') {
      const [c] = item.points as [[number, number]];
      commands.push(`PU${Math.round(t.x(c[0]) * unit)},${Math.round(-t.y(c[1]) * unit)};`);
      commands.push(`CI${Math.round((item.width / 2) * unit)};`);
    } else if (item.kind === 'text') {
      const [p] = item.points as [[number, number]];
      commands.push(`PU${Math.round(t.x(p[0]) * unit)},${Math.round(-t.y(p[1]) * unit)};`);
      commands.push(`LB${(item.text ?? '').replaceAll(';', '')}\x03`);
    }
  }
  commands.push('PU;', 'SP0;', '');
  return { filename: `${layer.replaceAll('.', '_')}.hpgl`, content: commands.join('\n') };
}

export function plotLayerPostScript(
  board: Board,
  layer: string,
  options: PlotOptions = {},
): OutputFile {
  const t = transform(board, options);
  const pt = 72 / 25.4;
  const lines = [
    '%!PS-Adobe-3.0',
    `%%Title: ${layer}`,
    '%%Creator: Dockflow',
    `%%BoundingBox: 0 0 ${Math.ceil(t.bounds.width * t.scale * pt)} ${Math.ceil(t.bounds.height * t.scale * pt)}`,
    '%%EndComments',
    `${pt} ${pt} scale`,
    `${f3(-t.bounds.minX * t.scale)} ${f3((t.bounds.minY + t.bounds.height) * t.scale)} translate`,
    '1 -1 scale',
    options.colour === false ? '0 setgray' : '0.2 0.2 0.8 setrgbcolor',
  ];
  for (const item of layerItems(board, layer)) {
    if (item.kind === 'line') {
      const [a, b] = item.points as [[number, number], [number, number]];
      lines.push(
        `${f3(item.width * t.scale)} setlinewidth`,
        'newpath',
        `${f3(t.x(a[0]))} ${f3(t.y(a[1]))} moveto`,
        `${f3(t.x(b[0]))} ${f3(t.y(b[1]))} lineto`,
        'stroke',
      );
    } else if (item.kind === 'rect') {
      const [a, b] = item.points as [[number, number], [number, number]];
      lines.push(
        `${f3(Math.min(t.x(a[0]), t.x(b[0])))} ${f3(t.y(a[1]))} ${f3(Math.abs(b[0] - a[0]) * t.scale)} ${f3(Math.abs(b[1] - a[1]) * t.scale)} rectfill`,
      );
    } else if (item.kind === 'circle') {
      const [c] = item.points as [[number, number]];
      lines.push(
        'newpath',
        `${f3(t.x(c[0]))} ${f3(t.y(c[1]))} ${f3((item.width / 2) * t.scale)} 0 360 arc`,
        item.filled ? 'fill' : 'stroke',
      );
    } else if (item.kind === 'text') {
      const [p] = item.points as [[number, number]];
      lines.push(
        '/Helvetica findfont 1.5 scalefont setfont',
        `${f3(t.x(p[0]))} ${f3(t.y(p[1]))} moveto`,
        `(${(item.text ?? '').replaceAll(/[()\\]/g, '')}) show`,
      );
    }
  }
  lines.push('showpage', '%%EOF', '');
  return { filename: `${layer.replaceAll('.', '_')}.ps`, content: lines.join('\n') };
}

/** Minimal valid PDF (uncompressed content stream) for drawings/plots. */
export function pdfFromDrawItems(
  title: string,
  widthMm: number,
  heightMm: number,
  draw: (api: {
    line: (x1: number, y1: number, x2: number, y2: number, width: number) => void;
    rect: (x: number, y: number, w: number, h: number, filled: boolean) => void;
    circle: (x: number, y: number, r: number, filled: boolean) => void;
    text: (x: number, y: number, size: number, value: string) => void;
  }) => void,
): string {
  const pt = 72 / 25.4;
  const ops: string[] = ['0.1 0.1 0.1 RG', '0.1 0.1 0.1 rg'];
  const px = (v: number) => f3(v * pt);
  const py = (v: number) => f3((heightMm - v) * pt);
  draw({
    line: (x1, y1, x2, y2, width) =>
      ops.push(`${px(width)} w`, `${px(x1)} ${py(y1)} m ${px(x2)} ${py(y2)} l S`),
    rect: (x, y, w, h, filled) =>
      ops.push(`${px(x)} ${py(y + h)} ${px(w)} ${px(h)} re ${filled ? 'f' : 'S'}`),
    circle: (x, y, r, filled) => {
      const k = 0.5523 * r;
      ops.push(
        `${px(x + r)} ${py(y)} m`,
        `${px(x + r)} ${py(y - k)} ${px(x + k)} ${py(y - r)} ${px(x)} ${py(y - r)} c`,
        `${px(x - k)} ${py(y - r)} ${px(x - r)} ${py(y - k)} ${px(x - r)} ${py(y)} c`,
        `${px(x - r)} ${py(y + k)} ${px(x - k)} ${py(y + r)} ${px(x)} ${py(y + r)} c`,
        `${px(x + k)} ${py(y + r)} ${px(x + r)} ${py(y + k)} ${px(x + r)} ${py(y)} c`,
        filled ? 'f' : 'S',
      );
    },
    text: (x, y, size, value) =>
      ops.push(
        'BT',
        `/F1 ${f3(size * pt)} Tf`,
        `${px(x)} ${py(y)} Td`,
        `(${value.replaceAll(/[()\\]/g, '')}) Tj`,
        'ET',
      ),
  });
  const stream = ops.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f3(widthMm * pt)} ${f3(heightMm * pt)}] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Title (${title.replaceAll(/[()\\]/g, '')}) /Creator (Dockflow) >>`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return pdf;
}

export function plotLayerPdf(board: Board, layer: string, options: PlotOptions = {}): OutputFile {
  const t = transform(board, options);
  const items = layerItems(board, layer);
  const content = pdfFromDrawItems(
    layer,
    Math.max(t.bounds.width * t.scale, 10),
    Math.max(t.bounds.height * t.scale, 10),
    (api) => {
      for (const item of items) {
        if (item.kind === 'line') {
          const [a, b] = item.points as [[number, number], [number, number]];
          api.line(
            t.x(a[0]) - t.bounds.minX * t.scale,
            t.y(a[1]) - t.bounds.minY * t.scale,
            t.x(b[0]) - t.bounds.minX * t.scale,
            t.y(b[1]) - t.bounds.minY * t.scale,
            item.width * t.scale,
          );
        } else if (item.kind === 'rect') {
          const [a, b] = item.points as [[number, number], [number, number]];
          api.rect(
            Math.min(t.x(a[0]), t.x(b[0])) - t.bounds.minX * t.scale,
            t.y(a[1]) - t.bounds.minY * t.scale,
            Math.abs(b[0] - a[0]) * t.scale,
            Math.abs(b[1] - a[1]) * t.scale,
            true,
          );
        } else if (item.kind === 'circle') {
          const [c] = item.points as [[number, number]];
          api.circle(
            t.x(c[0]) - t.bounds.minX * t.scale,
            t.y(c[1]) - t.bounds.minY * t.scale,
            (item.width / 2) * t.scale,
            !!item.filled,
          );
        } else if (item.kind === 'text') {
          const [p] = item.points as [[number, number]];
          api.text(
            t.x(p[0]) - t.bounds.minX * t.scale,
            t.y(p[1]) - t.bounds.minY * t.scale,
            1.5,
            item.text ?? '',
          );
        }
      }
    },
  );
  return { filename: `${layer.replaceAll('.', '_')}.pdf`, content };
}

export type PlotFormat = 'svg' | 'dxf' | 'hpgl' | 'ps' | 'pdf';
export function plotLayer(
  board: Board,
  layer: string,
  format: PlotFormat,
  options: PlotOptions = {},
): OutputFile {
  if (format === 'dxf') return plotLayerDxf(board, layer, options);
  if (format === 'hpgl') return plotLayerHpgl(board, layer, options);
  if (format === 'ps') return plotLayerPostScript(board, layer, options);
  if (format === 'pdf') return plotLayerPdf(board, layer, options);
  return plotLayerSvg(board, layer, options);
}

// --- Assembly + fabrication drawings ------------------------------------------
export function assemblyDrawing(
  board: Board,
  side: 'top' | 'bottom',
  format: 'svg' | 'pdf' = 'svg',
  dnpReferences: string[] = [],
): OutputFile {
  const bounds = boardBounds(board);
  const layer = side === 'top' ? 'F.Cu' : 'B.Cu';
  const footprints = board.footprints.filter(
    (fp) => fp.layer === layer && !fp.reference.startsWith('#'),
  );
  if (format === 'pdf') {
    const content = pdfFromDrawItems(
      `Assembly ${side}`,
      Math.max(bounds.width + 20, 60),
      Math.max(bounds.height + 30, 60),
      (api) => {
        api.text(5, 8, 4, `Assembly drawing — ${side} side`);
        api.rect(5, 12, bounds.width, bounds.height, false);
        for (const fp of footprints) {
          const x =
            5 + (side === 'bottom' ? bounds.width - (fp.x - bounds.minX) : fp.x - bounds.minX);
          const y = 12 + (fp.y - bounds.minY);
          api.rect(
            x - fp.courtyardWidth / 2,
            y - fp.courtyardHeight / 2,
            fp.courtyardWidth,
            fp.courtyardHeight,
            false,
          );
          api.circle(x - fp.courtyardWidth / 2 + 0.5, y - fp.courtyardHeight / 2 + 0.5, 0.3, true);
          api.text(
            x - fp.courtyardWidth / 2,
            y - fp.courtyardHeight / 2 - 0.5,
            1.6,
            dnpReferences.includes(fp.reference) ? `${fp.reference} DNP` : fp.reference,
          );
        }
      },
    );
    return { filename: `assembly-${side}.pdf`, content };
  }
  const parts = footprints
    .map((fp) => {
      const x = side === 'bottom' ? bounds.minX + bounds.width - (fp.x - bounds.minX) : fp.x;
      const dnp = dnpReferences.includes(fp.reference);
      return `<g opacity="${dnp ? 0.35 : 1}"><rect x="${f3(x - fp.courtyardWidth / 2)}" y="${f3(fp.y - fp.courtyardHeight / 2)}" width="${f3(fp.courtyardWidth)}" height="${f3(fp.courtyardHeight)}" fill="none" stroke="#111"/><circle cx="${f3(x - fp.courtyardWidth / 2 + 0.5)}" cy="${f3(fp.y - fp.courtyardHeight / 2 + 0.5)}" r="0.3" fill="#111"/><text x="${f3(x)}" y="${f3(fp.y)}" font-size="1.6" text-anchor="middle">${esc(fp.reference)}${dnp ? ' DNP' : ''}</text><text x="${f3(x)}" y="${f3(fp.y + 2)}" font-size="1.2" text-anchor="middle" fill="#555">${esc(fp.value)}</text></g>`;
    })
    .join('\n');
  return {
    filename: `assembly-${side}.svg`,
    content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f3(bounds.minX - 5)} ${f3(bounds.minY - 12)} ${f3(bounds.width + 10)} ${f3(bounds.height + 17)}">\n<text x="${f3(bounds.minX)}" y="${f3(bounds.minY - 6)}" font-size="4">Assembly drawing — ${side} side</text>\n<rect x="${f3(bounds.minX)}" y="${f3(bounds.minY)}" width="${f3(bounds.width)}" height="${f3(bounds.height)}" fill="none" stroke="#111"/>\n${parts}\n</svg>\n`,
  };
}

export function fabricationDrawing(board: Board, format: 'svg' | 'pdf' = 'svg'): OutputFile {
  const bounds = boardBounds(board);
  const drills = new Map<number, number>();
  for (const via of board.vias) drills.set(via.drill, (drills.get(via.drill) ?? 0) + 1);
  for (const fp of board.footprints)
    for (const pad of fp.pads)
      if (pad.drill) drills.set(pad.drill, (drills.get(pad.drill) ?? 0) + 1);
  const drillRows = [...drills.entries()].sort((a, b) => a[0] - b[0]);
  const stackup = board.layers.filter((layer) => layer.name.endsWith('.Cu'));
  if (format === 'pdf') {
    const content = pdfFromDrawItems(
      'Fabrication drawing',
      Math.max(bounds.width + 70, 120),
      Math.max(bounds.height + 40, 90),
      (api) => {
        api.text(5, 8, 4, 'Fabrication drawing');
        api.rect(5, 14, bounds.width, bounds.height, false);
        api.line(5, 14 + bounds.height + 4, 5 + bounds.width, 14 + bounds.height + 4, 0.1);
        api.text(5, 14 + bounds.height + 8, 2.5, `${f3(bounds.width)} mm`);
        api.line(5 + bounds.width + 4, 14, 5 + bounds.width + 4, 14 + bounds.height, 0.1);
        api.text(5 + bounds.width + 6, 14 + bounds.height / 2, 2.5, `${f3(bounds.height)} mm`);
        let y = 16;
        api.text(5 + bounds.width + 18, y, 3, 'Stackup');
        y += 5;
        for (const layer of stackup) {
          api.text(5 + bounds.width + 18, y, 2.2, `${layer.name} signal`);
          y += 4;
        }
        api.text(5 + bounds.width + 18, y, 2.2, `Thickness ${board.thickness} mm`);
        y += 8;
        api.text(5 + bounds.width + 18, y, 3, 'Drill table');
        y += 5;
        for (const [diameter, count] of drillRows) {
          api.text(5 + bounds.width + 18, y, 2.2, `d ${diameter} mm x ${count}`);
          y += 4;
        }
      },
    );
    return { filename: 'fabrication.pdf', content };
  }
  const stackupText = stackup
    .map(
      (layer, i) =>
        `<text x="${f3(bounds.minX + bounds.width + 18)}" y="${f3(bounds.minY + 6 + i * 4)}" font-size="2.2">${esc(layer.name)} signal</text>`,
    )
    .join('\n');
  const drillText = drillRows
    .map(
      ([d, count], i) =>
        `<text x="${f3(bounds.minX + bounds.width + 18)}" y="${f3(bounds.minY + 22 + i * 4)}" font-size="2.2">⌀ ${d} mm × ${count}</text>`,
    )
    .join('\n');
  return {
    filename: 'fabrication.svg',
    content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f3(bounds.minX - 5)} ${f3(bounds.minY - 14)} ${f3(bounds.width + 75)} ${f3(bounds.height + 30)}">
<text x="${f3(bounds.minX)}" y="${f3(bounds.minY - 7)}" font-size="4">Fabrication drawing</text>
<rect x="${f3(bounds.minX)}" y="${f3(bounds.minY)}" width="${f3(bounds.width)}" height="${f3(bounds.height)}" fill="none" stroke="#111"/>
<line x1="${f3(bounds.minX)}" y1="${f3(bounds.minY + bounds.height + 4)}" x2="${f3(bounds.minX + bounds.width)}" y2="${f3(bounds.minY + bounds.height + 4)}" stroke="#111" stroke-width="0.1"/>
<text x="${f3(bounds.minX + bounds.width / 2)}" y="${f3(bounds.minY + bounds.height + 8)}" font-size="2.5" text-anchor="middle">${f3(bounds.width)} mm</text>
<line x1="${f3(bounds.minX + bounds.width + 4)}" y1="${f3(bounds.minY)}" x2="${f3(bounds.minX + bounds.width + 4)}" y2="${f3(bounds.minY + bounds.height)}" stroke="#111" stroke-width="0.1"/>
<text x="${f3(bounds.minX + bounds.width + 6)}" y="${f3(bounds.minY + bounds.height / 2)}" font-size="2.5">${f3(bounds.height)} mm</text>
<text x="${f3(bounds.minX + bounds.width + 18)}" y="${f3(bounds.minY + 2)}" font-size="3">Stackup</text>
${stackupText}
<text x="${f3(bounds.minX + bounds.width + 18)}" y="${f3(bounds.minY + 6 + stackup.length * 4)}" font-size="2.2">Thickness ${board.thickness} mm</text>
<text x="${f3(bounds.minX + bounds.width + 18)}" y="${f3(bounds.minY + 18)}" font-size="3">Drill table</text>
${drillText}
</svg>
`,
  };
}
