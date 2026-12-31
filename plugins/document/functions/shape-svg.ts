import { iconDefinition } from './icon-definition';
import { normalizeDocumentShape } from './normalize-document-shape';
import { shapeDefinition } from './shape-definition';
import { DASH_ARRAYS, type DocumentShape } from './shapes';

function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function effectFilter(shape: DocumentShape, id: string): string {
  switch (shape.effect) {
    case 'shadow':
      return `<filter id="${id}" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="3" dy="3" stdDeviation="2.5" flood-opacity="0.35"/></filter>`;
    case 'glow':
      return `<filter id="${id}" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="${shape.fill}" flood-opacity="0.8"/></filter>`;
    case 'soft-edge':
      return `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6"/></filter>`;
    case 'bevel':
      return `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="1.5" dy="1.5" stdDeviation="0.8" flood-opacity="0.45"/><feDropShadow dx="-1.5" dy="-1.5" stdDeviation="0.8" flood-color="#ffffff" flood-opacity="0.7"/></filter>`;
    default:
      return '';
  }
}

function wrappedLines(text: string, widthCm: number, marginCm: number): string[] {
  const chars = Math.max(4, Math.floor(((widthCm - marginCm * 2) * 10) / 3.4));
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (line && line.length + word.length + 1 > chars) {
        lines.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    lines.push(line);
  }
  return lines.slice(0, 12);
}

/**
 * Deterministic SVG for a shape/icon. Shapes use a 100x100 unit box
 * stretched to width/height (real geometry); icons keep their 24x24
 * aspect. Text is centred (or aligned) inside the margin box.
 */
export function shapeSvg(input: DocumentShape): string {
  const shape = normalizeDocumentShape(input);
  const uid = `${shape.kind}-${shape.shapeId}`.replace(/[^a-z0-9-]/gi, '');
  const gradientId = `grad-${uid}`;
  const filterId = `fx-${uid}`;
  const markerId = `arrow-${uid}`;
  const fill =
    shape.fillKind === 'none'
      ? 'none'
      : shape.fillKind === 'gradient'
        ? `url(#${gradientId})`
        : shape.fill;
  const dash = DASH_ARRAYS[shape.outlineDash];
  const strokeWidth = shape.kind === 'icon' ? shape.outlineWidthPt : shape.outlineWidthPt * 0.9;
  const common =
    `fill="${fill}" fill-rule="evenodd" stroke="${shape.outline}" ` +
    `stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"` +
    (dash ? ` stroke-dasharray="${dash}"` : '') +
    (shape.arrowStart ? ` marker-start="url(#${markerId})"` : '') +
    (shape.arrowEnd ? ` marker-end="url(#${markerId})"` : '');
  const defs = [
    shape.fillKind === 'gradient'
      ? `<linearGradient id="${gradientId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shape.fill}"/><stop offset="1" stop-color="${shape.gradientTo}"/></linearGradient>`
      : '',
    effectFilter(shape, filterId),
    shape.arrowStart || shape.arrowEnd
      ? `<marker id="${markerId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1 L9 5 L1 9 Z" fill="${shape.outline}"/></marker>`
      : '',
  ].join('');
  const filterAttr = effectFilter(shape, filterId) ? ` filter="url(#${filterId})"` : '';

  if (shape.kind === 'icon') {
    const iconDef = iconDefinition(shape.shapeId);
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" role="img" ` +
      `aria-label="${escapeXml(shape.altText || shape.shapeId)}"><defs>${defs}</defs>` +
      `<path d="${iconDef.path}" ${common} fill="${shape.fillKind === 'solid' ? shape.fill : 'none'}"${filterAttr}/></svg>`
    );
  }

  const definition = shapeDefinition(shape.shapeId);
  const lines = shape.text ? wrappedLines(shape.text, shape.widthCm, shape.marginCm) : [];
  const fontSize = shape.autofit
    ? Math.max(6, Math.min(15, 90 / Math.max(1, lines.length * 1.9)))
    : 13;
  const anchor =
    shape.textAlign === 'left' ? 'start' : shape.textAlign === 'right' ? 'end' : 'middle';
  const textX =
    shape.textAlign === 'left'
      ? (shape.marginCm / shape.widthCm) * 100
      : shape.textAlign === 'right'
        ? 100 - (shape.marginCm / shape.widthCm) * 100
        : 50;
  const firstY = 50 - ((lines.length - 1) * fontSize * 0.62) / 2;
  const textSvg = lines.length
    ? `<text x="${textX}" y="${firstY}" text-anchor="${anchor}" dominant-baseline="middle" ` +
      `font-size="${fontSize}" fill="#ffffff" style="paint-order:stroke" stroke="rgba(0,0,0,0.25)" stroke-width="0.6"` +
      (shape.textDirection === 'vertical' ? ` transform="rotate(90 50 50)"` : '') +
      `>${lines
        .map(
          (line, index) =>
            `<tspan x="${textX}" dy="${index === 0 ? 0 : fontSize * 1.24}">${escapeXml(line)}</tspan>`,
        )
        .join('')}</text>`
    : '';
  const reflection =
    shape.effect === 'reflection'
      ? `<use href="#shape-${uid}" transform="translate(0 196) scale(1 -0.92)" opacity="0.28"/>`
      : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" ` +
    `aria-label="${escapeXml(shape.altText || shape.text || shape.shapeId)}"><defs>${defs}</defs>` +
    `<path id="shape-${uid}" d="${definition.path}" ${common}${filterAttr}/>${reflection}${textSvg}</svg>`
  );
}
