import { makeSlideShape, type SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { escapeXml } from './slide-clipboard-escape-xml';

/** Render a shape as a standalone SVG picture shape (Copy as Picture /
 * Paste Special → Picture). Geometry is inches at 96dpi. */
export function shapeToSvgPicture(shape: SlideShape): SlideShape {
  const w = Math.max(1, Math.round(shape.w * 96));
  const h = Math.max(1, Math.round(shape.h * 96));
  const fill = shape.fill === 'transparent' ? 'none' : shape.fill;
  const stroke = shape.lineColor === 'transparent' ? 'none' : shape.lineColor;
  const body =
    shape.kind === 'ellipse'
      ? `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2 - 1}" ry="${h / 2 - 1}" fill="${fill}" stroke="${stroke}" stroke-width="${shape.lineWidth}"/>`
      : shape.kind === 'line'
        ? `<line x1="0" y1="${h / 2}" x2="${w}" y2="${h / 2}" stroke="${stroke === 'none' ? shape.color : stroke}" stroke-width="${shape.lineWidth}"/>`
        : `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" fill="${fill}" stroke="${stroke}" stroke-width="${shape.lineWidth}"/>`;
  const text = shape.text
    ? `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" dominant-baseline="middle" font-family="${escapeXml(shape.fontFamily)}" font-size="${shape.fontSize}" font-weight="${shape.bold ? 'bold' : 'normal'}" font-style="${shape.italic ? 'italic' : 'normal'}" fill="${shape.color}">${escapeXml(shape.text.split('\n')[0] ?? '')}</text>`
    : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}${text}</svg>`;
  return makeSlideShape({
    kind: 'image',
    name: `Picture of ${shape.name || shape.kind}`,
    x: shape.x,
    y: shape.y,
    w: shape.w,
    h: shape.h,
    rotation: shape.rotation,
    opacity: shape.opacity,
    altText: shape.altText || shape.text,
    imageDataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
  });
}
