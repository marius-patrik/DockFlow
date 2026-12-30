import type { DocumentDrawing } from './draw';

/** Typst box fallback: real ink curves placed in a sized box. */
export function drawingTypst(drawing: DocumentDrawing): string {
  const curves = drawing.strokes
    .map((stroke) => {
      const step = Math.max(1, Math.floor(stroke.points.length / 80));
      const points = stroke.points.filter(
        (_, i) => i % step === 0 || i === stroke.points.length - 1,
      );
      if (points.length === 0) return '';
      const moves = points
        .map(
          (p, i) =>
            `curve.${i === 0 ? 'move' : 'line'}((${p.x.toFixed(1)}mm, ${p.y.toFixed(1)}mm))`,
        )
        .join(', ');
      return `#place(dx: 0pt, dy: 0pt)[#curve(stroke: ${stroke.widthMm}mm + rgb("${stroke.colour}"), ${moves})]`;
    })
    .filter(Boolean)
    .join('\n');
  const fill = drawing.background === 'transparent' ? '' : `, fill: rgb("${drawing.background}")`;
  return `#box(width: ${drawing.widthCm}cm, height: ${drawing.heightCm}cm${fill})[\n${curves}\n]`;
}
