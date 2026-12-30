import { MM_TO_PT } from './drawing-export';
import { pdfEscape } from './drawing-export-pdf-escape';
import type { GeneratedDrawing, RenderedDrawingSheet } from './drawings';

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
