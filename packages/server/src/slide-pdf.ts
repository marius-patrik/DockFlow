import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const value = Number.parseInt(match[1] ?? '', 16);
  return { r: ((value >> 16) & 255) / 255, g: ((value >> 8) & 255) / 255, b: (value & 255) / 255 };
}

/** Server-side PDF export: one page per visible slide, shapes + text.
 * Images/tables/charts render as labelled placeholders with their data
 * summarised in text — full-fidelity rendering stays with .pptx export. */
export async function exportDeckToPdf(deck: SlideDeck): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(deck.title);
  if (deck.properties.author) pdf.setAuthor(deck.properties.author);
  if (deck.properties.subject) pdf.setSubject(deck.properties.subject);
  if (deck.properties.keywords)
    pdf.setKeywords(
      deck.properties.keywords
        .split(/[;,]/)
        .map((k) => k.trim())
        .filter(Boolean),
    );
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pageW = deck.widthIn * 72;
  const pageH = deck.heightIn * 72;
  for (const slide of deck.slides) {
    if (slide.hidden) continue;
    const page = pdf.addPage([pageW, pageH]);
    const bg = hexToRgb(slide.background);
    if (bg)
      page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(bg.r, bg.g, bg.b) });
    for (const shape of slide.shapes) {
      if (shape.hidden) continue;
      const x = shape.x * 72;
      const y = pageH - (shape.y + shape.h) * 72;
      const w = shape.w * 72;
      const h = shape.h * 72;
      const fill = hexToRgb(shape.fill);
      if (fill && shape.kind !== 'text' && shape.kind !== 'line') {
        const draw = shape.kind === 'ellipse' ? 'ellipse' : 'rect';
        if (draw === 'ellipse')
          page.drawEllipse({
            x: x + w / 2,
            y: y + h / 2,
            xScale: w / 2,
            yScale: h / 2,
            color: rgb(fill.r, fill.g, fill.b),
            opacity: shape.opacity,
          });
        else
          page.drawRectangle({
            x,
            y,
            width: w,
            height: h,
            color: rgb(fill.r, fill.g, fill.b),
            opacity: shape.opacity,
          });
      }
      const label =
        shape.kind === 'table' && shape.table
          ? shape.table.rows.map((row) => row.join('  |  ')).join('\n')
          : shape.kind === 'chart' && shape.chart
            ? `${shape.chart.chartType} chart: ${shape.chart.series.map((s) => s.name).join(', ')}`
            : shape.kind === 'image'
              ? shape.altText || shape.name || 'Image'
              : shape.text;
      if (!label.trim()) continue;
      const color = hexToRgb(shape.color) ?? { r: 0.07, g: 0.07, b: 0.07 };
      const size = Math.max(6, Math.min(shape.fontSize, 96));
      const lines = label.split('\n').slice(0, 40);
      lines.forEach((line, index) => {
        const safe = line.replace(/[^\x20-\x7E]/g, '?').slice(0, 200);
        if (!safe) return;
        page.drawText(safe, {
          x: x + 4,
          y: y + h - size - index * size * shape.lineHeight,
          size,
          font: shape.bold ? bold : regular,
          color: rgb(color.r, color.g, color.b),
          opacity: shape.opacity,
        });
      });
    }
  }
  if (pdf.getPageCount() === 0) pdf.addPage([pageW, pageH]);
  return Buffer.from(await pdf.save());
}
