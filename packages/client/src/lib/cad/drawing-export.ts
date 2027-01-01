import type {
  DrawingPrimitive,
  GeneratedDrawing,
  RenderedDrawingSheet,
} from '@dockflow/plugin-cad/functions/drawings';

/**
 * Drawing export (Fusion parity §14): vector SVG per sheet, layered
 * DXF (R12 entities: LINE/LWPOLYLINE/CIRCLE/TEXT on named layers),
 * and multi-page vector PDF (hand-written, Helvetica text) from the
 * generated primitive list. DWG binary writing stays on the
 * translator path (.agents/requirements/fusion360-editor.md) — DXF is the
 * interchange export, stated in the parity notes.
 */

const escapeXml = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

function primitiveToSvg(primitive: DrawingPrimitive, heightMm: number): string {
  const y = (value: number) => (heightMm - value).toFixed(3);
  const x = (value: number) => value.toFixed(3);
  switch (primitive.kind) {
    case 'line':
      return `<line x1="${x(primitive.a[0])}" y1="${y(primitive.a[1])}" x2="${x(primitive.b[0])}" y2="${y(primitive.b[1])}" stroke="black" stroke-width="${primitive.widthMm ?? 0.25}"${primitive.dash ? ` stroke-dasharray="${primitive.dash}"` : ''}/>`;
    case 'polyline': {
      const points = primitive.points.map((p) => `${x(p[0])},${y(p[1])}`).join(' ');
      const tag = primitive.closed ? 'polygon' : 'polyline';
      return `<${tag} points="${points}" fill="none" stroke="black" stroke-width="${primitive.widthMm ?? 0.25}"${primitive.dash ? ` stroke-dasharray="${primitive.dash}"` : ''}/>`;
    }
    case 'polygon': {
      const points = primitive.points.map((p) => `${x(p[0])},${y(p[1])}`).join(' ');
      return `<polygon points="${points}" fill="${primitive.fill}"${primitive.opacity !== undefined ? ` fill-opacity="${primitive.opacity}"` : ''} stroke="none"/>`;
    }
    case 'circle':
      return `<circle cx="${x(primitive.centre[0])}" cy="${y(primitive.centre[1])}" r="${primitive.radiusMm.toFixed(3)}" fill="none" stroke="black" stroke-width="0.3"${primitive.dash ? ` stroke-dasharray="${primitive.dash}"` : ''}/>`;
    case 'text': {
      const anchor =
        primitive.anchor === 'middle' ? 'middle' : primitive.anchor === 'end' ? 'end' : 'start';
      return `<text x="${x(primitive.at[0])}" y="${y(primitive.at[1])}" font-family="sans-serif" font-size="${primitive.sizeMm}" text-anchor="${anchor}"${primitive.rotateDeg ? ` transform="rotate(${-primitive.rotateDeg} ${x(primitive.at[0])} ${y(primitive.at[1])})"` : ''}>${escapeXml(primitive.text)}</text>`;
    }
  }
}

export function drawingSheetToSvg(sheet: RenderedDrawingSheet): string {
  const layers = new Map<string, DrawingPrimitive[]>();
  for (const primitive of sheet.primitives) {
    const list = layers.get(primitive.layer) ?? [];
    list.push(primitive);
    layers.set(primitive.layer, list);
  }
  const groups = [...layers.entries()]
    .map(
      ([layer, primitives]) =>
        `<g id="layer-${escapeXml(layer)}">${primitives.map((p) => primitiveToSvg(p, sheet.heightMm)).join('')}</g>`,
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sheet.widthMm}mm" height="${sheet.heightMm}mm" viewBox="0 0 ${sheet.widthMm} ${sheet.heightMm}"><rect x="0" y="0" width="${sheet.widthMm}" height="${sheet.heightMm}" fill="white"/>${groups}</svg>`;
}

export function drawingToDxf(generated: GeneratedDrawing, sheetIndex = 0): string {
  const sheet = generated.sheets[sheetIndex];
  if (!sheet) throw new Error(`drawing has no sheet ${sheetIndex}`);
  const layers = [...new Set(sheet.primitives.map((p) => p.layer))];
  const lines: string[] = [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$INSUNITS',
    '70',
    '4',
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'TABLES',
    '0',
    'TABLE',
    '2',
    'LAYER',
    '70',
    String(layers.length),
  ];
  for (const layer of layers) {
    lines.push('0', 'LAYER', '2', layer, '70', '0', '62', '7', '6', 'CONTINUOUS');
  }
  lines.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');
  const pair = (code: number, value: string | number) => lines.push(String(code), String(value));
  const num = (value: number) => value.toFixed(4);
  for (const primitive of sheet.primitives) {
    if (primitive.kind === 'line') {
      pair(0, 'LINE');
      pair(8, primitive.layer);
      pair(10, num(primitive.a[0]));
      pair(20, num(primitive.a[1]));
      pair(30, '0');
      pair(11, num(primitive.b[0]));
      pair(21, num(primitive.b[1]));
      pair(31, '0');
    } else if (primitive.kind === 'polyline' || primitive.kind === 'polygon') {
      pair(0, 'LWPOLYLINE');
      pair(8, primitive.layer);
      pair(90, primitive.points.length);
      pair(70, primitive.kind === 'polygon' || primitive.closed ? 1 : 0);
      for (const point of primitive.points) {
        pair(10, num(point[0]));
        pair(20, num(point[1]));
      }
    } else if (primitive.kind === 'circle') {
      pair(0, 'CIRCLE');
      pair(8, primitive.layer);
      pair(10, num(primitive.centre[0]));
      pair(20, num(primitive.centre[1]));
      pair(30, '0');
      pair(40, num(primitive.radiusMm));
    } else {
      pair(0, 'TEXT');
      pair(8, primitive.layer);
      pair(10, num(primitive.at[0]));
      pair(20, num(primitive.at[1]));
      pair(30, '0');
      pair(40, num(primitive.sizeMm));
      pair(1, primitive.text.replaceAll('\n', ' '));
    }
  }
  lines.push('0', 'ENDSEC', '0', 'EOF');
  return `${lines.join('\n')}\n`;
}

const MM_TO_PT = 72 / 25.4;

function pdfEscape(text: string): string {
  return text
    .replaceAll('\\', '\\\\')
    .replaceAll('(', '\\(')
    .replaceAll(')', '\\)')
    .replace(/[^\x20-\x7e]/g, '?');
}

function sheetContentStream(sheet: RenderedDrawingSheet): string {
  const ops: string[] = [
    '1 1 1 rg',
    `0 0 ${(sheet.widthMm * MM_TO_PT).toFixed(2)} ${(sheet.heightMm * MM_TO_PT).toFixed(2)} re f`,
    '0 0 0 RG',
    '0 0 0 rg',
  ];
  const px = (value: number) => (value * MM_TO_PT).toFixed(2);
  for (const primitive of sheet.primitives) {
    if (primitive.kind === 'line') {
      ops.push(
        `${((primitive.widthMm ?? 0.25) * MM_TO_PT).toFixed(2)} w`,
        primitive.dash
          ? `[${primitive.dash
              .split(' ')
              .map((d) => (Number(d) * MM_TO_PT).toFixed(2))
              .join(' ')}] 0 d`
          : '[] 0 d',
        `${px(primitive.a[0])} ${px(primitive.a[1])} m ${px(primitive.b[0])} ${px(primitive.b[1])} l S`,
      );
    } else if (primitive.kind === 'polyline' || primitive.kind === 'polygon') {
      if (primitive.points.length === 0) continue;
      const path = primitive.points
        .map((point, index) => `${px(point[0])} ${px(point[1])} ${index === 0 ? 'm' : 'l'}`)
        .join(' ');
      if (primitive.kind === 'polygon') {
        const match = primitive.fill.match(/rgb\((\d+),(\d+),(\d+)\)/);
        const grey = match ? Number(match[1]) / 255 : 0;
        ops.push(`${grey.toFixed(3)} g`, `${path} h f`, '0 g');
      } else {
        ops.push(
          `${((primitive.widthMm ?? 0.25) * MM_TO_PT).toFixed(2)} w`,
          primitive.dash
            ? `[${primitive.dash
                .split(' ')
                .map((d) => (Number(d) * MM_TO_PT).toFixed(2))
                .join(' ')}] 0 d`
            : '[] 0 d',
          `${path}${primitive.closed ? ' h' : ''} S`,
        );
      }
    } else if (primitive.kind === 'circle') {
      const [cx, cy] = primitive.centre;
      const r = primitive.radiusMm;
      const k = r * 0.5523;
      ops.push(
        '[] 0 d',
        `${px(cx + r)} ${px(cy)} m`,
        `${px(cx + r)} ${px(cy + k)} ${px(cx + k)} ${px(cy + r)} ${px(cx)} ${px(cy + r)} c`,
        `${px(cx - k)} ${px(cy + r)} ${px(cx - r)} ${px(cy + k)} ${px(cx - r)} ${px(cy)} c`,
        `${px(cx - r)} ${px(cy - k)} ${px(cx - k)} ${px(cy - r)} ${px(cx)} ${px(cy - r)} c`,
        `${px(cx + k)} ${px(cy - r)} ${px(cx + r)} ${px(cy - k)} ${px(cx + r)} ${px(cy)} c S`,
      );
    } else {
      const sizePt = primitive.sizeMm * MM_TO_PT;
      const approxWidth = primitive.text.length * sizePt * 0.55;
      const anchorOffset =
        primitive.anchor === 'middle'
          ? approxWidth / 2
          : primitive.anchor === 'end'
            ? approxWidth
            : 0;
      ops.push(
        'BT',
        `/F1 ${sizePt.toFixed(2)} Tf`,
        `${(primitive.at[0] * MM_TO_PT - anchorOffset).toFixed(2)} ${px(primitive.at[1])} Td`,
        `(${pdfEscape(primitive.text)}) Tj`,
        'ET',
      );
    }
  }
  return ops.join('\n');
}

/** Multi-page vector PDF, one page per sheet at true sheet size. */
export function drawingToPdf(generated: GeneratedDrawing): Uint8Array {
  const objects: string[] = [];
  const pageObjectIds: number[] = [];
  // Object 1 catalog, 2 pages, 3 font; then page+content pairs.
  generated.sheets.forEach((sheet, index) => {
    const pageId = 4 + index * 2;
    const contentId = pageId + 1;
    pageObjectIds.push(pageId);
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${(sheet.widthMm * MM_TO_PT).toFixed(2)} ${(sheet.heightMm * MM_TO_PT).toFixed(2)}] ` +
      `/Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`;
    const stream = sheetContentStream(sheet);
    objects[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjectIds.length} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  const maxId = 3 + generated.sheets.length * 2;
  for (let id = 1; id <= maxId; id++) {
    offsets[id] = pdf.length;
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xrefAt = pdf.length;
  pdf += `xref\n0 ${maxId + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= maxId; id++) {
    pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${maxId + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}
