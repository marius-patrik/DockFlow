/**
 * Truncate a canvas overlay label (artboard name, guide readout) to the
 * screen width available for it, so neighbouring labels never overlap.
 * Width is estimated from the font size (average glyph advance ~0.6em);
 * the full label stays available through the Layers panel and tooltips.
 */
export function truncateCanvasLabel(label: string, maxWidthPx: number, fontSizePx: number): string {
  if (!Number.isFinite(maxWidthPx) || maxWidthPx <= 0) return '';
  const charWidth = Math.max(1, fontSizePx) * 0.6;
  const maxChars = Math.floor(maxWidthPx / charWidth);
  if (label.length <= maxChars) return label;
  if (maxChars <= 1) return '…';
  return `${label.slice(0, maxChars - 1).trimEnd()}…`;
}
