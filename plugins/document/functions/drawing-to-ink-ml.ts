import type { DocumentDrawing } from './draw';
import { esc } from './draw-esc';

export function drawingToInkMl(drawing: DocumentDrawing): string {
  const traces = drawing.strokes
    .map((stroke) => {
      const meta = esc(
        JSON.stringify({
          pen: stroke.pen,
          colour: stroke.colour,
          widthMm: stroke.widthMm,
          opacity: stroke.opacity,
          effect: stroke.effect,
        }),
      );
      const points = stroke.points
        .map(
          (p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.pressure.toFixed(2)} ${Math.round(p.t)}`,
        )
        .join(', ');
      return `  <trace id="${esc(stroke.id)}"><annotation type="dockflow">${meta}</annotation>${points}</trace>`;
    })
    .join('\n');
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<ink xmlns="http://www.w3.org/2003/InkML">\n' +
    '  <traceFormat><channel name="X" type="decimal"/><channel name="Y" type="decimal"/>' +
    '<channel name="F" type="decimal"/><channel name="T" type="integer"/></traceFormat>\n' +
    `  <annotation type="dockflow-drawing">${esc(
      JSON.stringify({
        widthCm: drawing.widthCm,
        heightCm: drawing.heightCm,
        wrap: drawing.wrap,
        align: drawing.align,
        rotation: drawing.rotation,
        background: drawing.background,
        altText: drawing.altText,
        annotation: drawing.annotation,
      }),
    )}</annotation>\n${traces}\n</ink>\n`
  );
}
