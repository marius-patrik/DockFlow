import type { PrintSettings } from './prepress-types';
import type { PrinterMark } from './printer-mark';

/** Printer's marks geometry around a trim box (§21): trim marks,
 * registration targets, colour bars, page info. Renderers (PDF/EPS)
 * draw these verbatim. */
export function printerMarks(
  trim: { width: number; height: number },
  settings: Pick<PrintSettings, 'marks' | 'markOffset'>,
  pageInfo = '',
): PrinterMark[] {
  const marks: PrinterMark[] = [];
  const offset = Math.max(6, settings.markOffset);
  const len = 24;
  const { width: w, height: h } = trim;
  if (settings.marks.trim) {
    const segments: PrinterMark['segments'] = [];
    for (const [cx, cy, sx, sy] of [
      [0, 0, -1, -1],
      [w, 0, 1, -1],
      [0, h, -1, 1],
      [w, h, 1, 1],
    ] as const) {
      segments.push({ x1: cx + sx * offset, y1: cy, x2: cx + sx * (offset + len), y2: cy });
      segments.push({ x1: cx, y1: cy + sy * offset, x2: cx, y2: cy + sy * (offset + len) });
    }
    marks.push({ kind: 'trim', segments, circles: [], swatches: [] });
  }
  if (settings.marks.registration) {
    const circles = [
      { x: w / 2, y: -(offset + 12), r: 9 },
      { x: w / 2, y: h + offset + 12, r: 9 },
      { x: -(offset + 12), y: h / 2, r: 9 },
      { x: w + offset + 12, y: h / 2, r: 9 },
    ];
    const segments = circles.flatMap((c) => [
      { x1: c.x - 14, y1: c.y, x2: c.x + 14, y2: c.y },
      { x1: c.x, y1: c.y - 14, x2: c.x, y2: c.y + 14 },
    ]);
    marks.push({ kind: 'registration', segments, circles, swatches: [] });
  }
  if (settings.marks.colorBars) {
    const colors = [
      '#00aeef',
      '#ec008c',
      '#fff200',
      '#000000',
      '#ff0000',
      '#00ff00',
      '#0000ff',
      '#808080',
    ];
    marks.push({
      kind: 'color-bar',
      segments: [],
      circles: [],
      swatches: colors.map((color, i) => ({
        x: i * 18,
        y: -(offset + 30),
        size: 16,
        color,
      })),
    });
  }
  if (settings.marks.pageInfo) {
    marks.push({
      kind: 'page-info',
      segments: [],
      circles: [],
      swatches: [],
      text: { x: 0, y: h + offset + 24, value: pageInfo },
    });
  }
  return marks;
}
