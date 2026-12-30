import { escapeXml } from './drawing-export-escape-xml';
import type { DrawingPrimitive, RenderedDrawingSheet } from './drawings';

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
