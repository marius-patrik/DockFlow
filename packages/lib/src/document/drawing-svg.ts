import type { DocumentDrawing, InkStroke } from '@dockflow/lib/document/draw';
import { esc } from '@dockflow/lib/document/draw-esc';
import { pressureWidthFactor } from '@dockflow/lib/document/pressure-width-factor';

function strokeSvg(stroke: InkStroke): string {
  const blend =
    stroke.pen === 'highlighter' || stroke.pen === 'markup' ? ';mix-blend-mode:multiply' : '';
  const filter =
    stroke.effect === 'glow'
      ? `;filter:drop-shadow(0 0 1.2mm ${stroke.colour})`
      : stroke.effect === 'shadow'
        ? ';filter:drop-shadow(0.6mm 0.6mm 0.4mm rgba(0,0,0,0.45))'
        : stroke.effect === 'soft'
          ? ';filter:blur(0.35mm)'
          : '';
  const dash = stroke.pen === 'pencil' ? ' stroke-dasharray="0.7 0.25"' : '';
  const opacity = stroke.pen === 'pencil' ? stroke.opacity * 0.8 : stroke.opacity;
  const points = stroke.points.filter(
    (_, i) =>
      i % Math.max(1, Math.floor(stroke.points.length / 400)) === 0 ||
      i === stroke.points.length - 1,
  );
  if (points.length === 1) {
    const p = points[0]!;
    const r = (stroke.widthMm * pressureWidthFactor(stroke.pen, p.pressure)) / 2;
    return `<circle cx="${p.x.toFixed(2)}" cy="${p.y.toFixed(2)}" r="${r.toFixed(2)}" fill="${stroke.colour}" opacity="${opacity}" style="mix-blend-mode:${blend ? 'multiply' : 'normal'}${filter}"/>`;
  }
  const segments: string[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const width = stroke.widthMm * pressureWidthFactor(stroke.pen, (a.pressure + b.pressure) / 2);
    segments.push(
      `<path d="M${a.x.toFixed(2)} ${a.y.toFixed(2)} L${b.x.toFixed(2)} ${b.y.toFixed(2)}" stroke="${stroke.colour}" stroke-width="${width.toFixed(2)}" stroke-linecap="round" fill="none" opacity="${opacity}"${dash} style="${blend.slice(1)}${filter}"/>`,
    );
  }
  return segments.join('');
}

export function drawingSvg(drawing: DocumentDrawing): string {
  const w = drawing.widthCm * 10;
  const h = drawing.heightCm * 10;
  const background =
    drawing.background === 'transparent'
      ? ''
      : `<rect width="${w}" height="${h}" fill="${drawing.background}"/>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" ` +
    `width="${drawing.widthCm}cm" height="${drawing.heightCm}cm" role="img" ` +
    `aria-label="${esc(drawing.altText || 'Drawing')}">${background}` +
    drawing.strokes.map(strokeSvg).join('') +
    '</svg>'
  );
}
