import { escapeXml } from './escape-xml';
import type { DocumentTextObject } from './text-object-types';

export function wordArtText(object: DocumentTextObject, width: number, height: number): string {
  const font = `font-family="${escapeXml(object.fontFamily || 'sans-serif')}" font-size="${object.fontSizePt * 1.6}" font-weight="700" letter-spacing="${object.letterSpacingPt}"`;
  const fill =
    object.fillKind === 'none'
      ? `fill="none" stroke="${object.outline}" stroke-width="1.5"`
      : `fill="url(#wa-grad)" stroke="${object.outline}" stroke-width="0.8"`;
  const label = escapeXml(object.text.split('\n')[0] || 'WordArt');
  const cx = width / 2;
  const cy = height / 2;
  switch (object.transform) {
    case 'arch-up':
      return `<defs><path id="wa-path" d="M ${width * 0.05} ${height * 0.85} Q ${cx} ${-height * 0.25} ${width * 0.95} ${height * 0.85}" fill="none"/></defs><text ${font} ${fill}><textPath href="#wa-path" startOffset="50%" text-anchor="middle">${label}</textPath></text>`;
    case 'arch-down':
      return `<defs><path id="wa-path" d="M ${width * 0.05} ${height * 0.15} Q ${cx} ${height * 1.25} ${width * 0.95} ${height * 0.15}" fill="none"/></defs><text ${font} ${fill}><textPath href="#wa-path" startOffset="50%" text-anchor="middle">${label}</textPath></text>`;
    case 'wave':
      return `<defs><path id="wa-path" d="M ${width * 0.03} ${cy} Q ${width * 0.25} ${height * 0.05} ${cx} ${cy} T ${width * 0.97} ${cy}" fill="none"/></defs><text ${font} ${fill}><textPath href="#wa-path" startOffset="50%" text-anchor="middle">${label}</textPath></text>`;
    case 'circle':
      return `<defs><path id="wa-path" d="M ${cx} ${height * 0.08} A ${width * 0.42} ${height * 0.42} 0 1 1 ${cx - 0.1} ${height * 0.08}" fill="none"/></defs><text ${font} ${fill}><textPath href="#wa-path" startOffset="0%">${label}</textPath></text>`;
    case 'chevron':
      return `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="middle" ${font} ${fill} transform="translate(0 ${height * 0.1}) skewY(-6)">${label}</text>`;
    case 'triangle':
      return `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="middle" ${font} ${fill} transform="translate(${cx} ${cy}) scale(1 1.25) translate(${-cx} ${-cy})">${label}</text>`;
    case 'slant-up':
      return `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="middle" ${font} ${fill} transform="skewY(-8)">${label}</text>`;
    case 'slant-down':
      return `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="middle" ${font} ${fill} transform="skewY(8)">${label}</text>`;
    case 'fade':
      return `<defs><linearGradient id="wa-fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.15"/><stop offset="1" stop-color="#ffffff" stop-opacity="0.85"/></linearGradient></defs><text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="middle" ${font} ${fill}>${label}</text><rect width="${width}" height="${height}" fill="url(#wa-fade)"/>`;
    default:
      return `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="middle" ${font} ${fill}>${label}</text>`;
  }
}
