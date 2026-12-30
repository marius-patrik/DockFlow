import { dashArray } from './dash-array';
import { effectFilter } from './effect-filter';
import { escapeXml } from './escape-xml';
import { normalizeTextObject } from './normalize-text-object';
import { wordArtText } from './word-art-text';
import { wrapLines } from './wrap-lines';

export function textObjectSvg(raw: unknown): string {
  const object = normalizeTextObject(raw);
  const width = Math.round(object.widthCm * 40);
  const height = Math.round(object.heightCm * 40);
  const grad =
    object.fillKind === 'gradient'
      ? `<linearGradient id="wa-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${object.gradientTo}"/><stop offset="1" stop-color="${object.fill}"/></linearGradient>`
      : `<linearGradient id="wa-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${object.fill}"/><stop offset="1" stop-color="${object.fill}"/></linearGradient>`;
  const filter = effectFilter(object, 'obj-effect');
  const filterAttr = filter ? ' filter="url(#obj-effect)"' : '';
  let body = '';
  if (object.kind === 'wordart') {
    body = wordArtText(object, width, height);
  } else if (object.kind === 'signature') {
    const signed = object.signedName
      ? `<text x="24" y="${height * 0.42}" font-family="cursive" font-size="26" fill="#1f3864">${escapeXml(object.signedName)}</text>`
      : '';
    const date = object.showDate
      ? `<text x="${width - 24}" y="${height * 0.42}" text-anchor="end" font-size="13" fill="#595959">${object.signedAt ? escapeXml(object.signedAt.slice(0, 10)) : 'Date'}</text>`
      : '';
    body =
      `<rect width="${width}" height="${height}" fill="#ffffff"/>${signed}${date}` +
      `<line x1="16" y1="${height * 0.52}" x2="${width - 16}" y2="${height * 0.52}" stroke="#404040" stroke-width="1.5"/>` +
      `<text x="16" y="${height * 0.52 + 4}" font-size="15" fill="#404040">✕</text>` +
      `<text x="36" y="${height * 0.52 + 20}" font-size="14" fill="#262626">${escapeXml(object.signerName || 'Signer')}</text>` +
      (object.signerTitle
        ? `<text x="36" y="${height * 0.52 + 38}" font-size="12" fill="#595959">${escapeXml(object.signerTitle)}</text>`
        : '') +
      (object.signerEmail
        ? `<text x="36" y="${height * 0.52 + 54}" font-size="12" fill="#595959">${escapeXml(object.signerEmail)}</text>`
        : '');
  } else if (object.kind === 'object') {
    const label = object.fileName || object.objectType;
    if (object.displayAsIcon) {
      body =
        `<rect x="${width / 2 - 30}" y="14" width="60" height="72" rx="6" fill="#ffffff" stroke="${object.outline}" stroke-width="2"/>` +
        `<path d="M ${width / 2 + 12} 14 L ${width / 2 + 30} 32 L ${width / 2 + 12} 32 Z" fill="${object.gradientTo}"/>` +
        `<text x="${width / 2}" y="66" text-anchor="middle" font-size="15" font-weight="700" fill="${object.outline}">${escapeXml(object.objectType.slice(0, 4).toUpperCase())}</text>` +
        `<text x="${width / 2}" y="108" text-anchor="middle" font-size="13" fill="#262626">${escapeXml(label)}</text>` +
        (object.linkToFile
          ? `<text x="${width / 2}" y="126" text-anchor="middle" font-size="11" fill="#595959">linked</text>`
          : '');
    } else {
      const lines = wrapLines(
        object.content || object.text || label,
        Math.max(8, Math.floor(width / 9)),
      ).slice(0, 12);
      body =
        `<rect width="${width}" height="${height}" fill="#ffffff" stroke="${object.outline}" stroke-width="1.5"/>` +
        `<rect width="${width}" height="24" fill="${object.gradientTo}"/>` +
        `<text x="10" y="17" font-size="13" font-weight="700" fill="#1f3864">${escapeXml(label)}</text>` +
        lines
          .map(
            (line, index) =>
              `<text x="10" y="${46 + index * 17}" font-size="13" font-family="monospace" fill="#262626">${escapeXml(line)}</text>`,
          )
          .join('');
    }
  } else {
    const fill =
      object.fillKind === 'none'
        ? 'none'
        : object.fillKind === 'gradient'
          ? 'url(#wa-grad)'
          : object.fill;
    const stroke =
      object.outlineWidthPt > 0
        ? ` stroke="${object.outline}" stroke-width="${object.outlineWidthPt}"${dashArray(object.outlineDash)}`
        : '';
    const double =
      object.outlineDash === 'double' && object.outlineWidthPt > 0
        ? `<rect x="4" y="4" width="${width - 8}" height="${height - 8}" fill="none" stroke="${object.outline}" stroke-width="0.8"/>`
        : '';
    const marginX = object.marginLeftCm * 40;
    const marginRight = object.marginRightCm * 40;
    const marginTop = object.marginTopCm * 40;
    const gap = object.columnGapCm * 40;
    const columnWidth =
      (width - marginX - marginRight - (object.columns - 1) * gap) / object.columns;
    const charsPerLine = Math.max(4, Math.floor(columnWidth / (object.fontSizePt * 0.72)));
    const lineHeight = object.fontSizePt * 1.55;
    const linesPerColumn = Math.max(
      1,
      Math.floor((height - marginTop - object.marginBottomCm * 40) / lineHeight),
    );
    const lines = wrapLines(object.text, charsPerLine);
    const anchor =
      object.textAlign === 'center' ? 'middle' : object.textAlign === 'right' ? 'end' : 'start';
    const texts: string[] = [];
    lines.slice(0, linesPerColumn * object.columns).forEach((line, index) => {
      const column = Math.floor(index / linesPerColumn);
      const row = index % linesPerColumn;
      const columnX = marginX + column * (columnWidth + gap);
      const x =
        object.textAlign === 'center'
          ? columnX + columnWidth / 2
          : object.textAlign === 'right'
            ? columnX + columnWidth
            : columnX;
      const usedLines = Math.min(lines.length, linesPerColumn);
      const startY =
        object.verticalAlign === 'middle'
          ? (height - usedLines * lineHeight) / 2 + lineHeight * 0.8
          : object.verticalAlign === 'bottom'
            ? height - object.marginBottomCm * 40 - (usedLines - 1) * lineHeight
            : marginTop + lineHeight * 0.8;
      texts.push(
        `<text x="${x}" y="${startY + row * lineHeight}" text-anchor="${anchor}" font-family="${escapeXml(object.fontFamily || 'sans-serif')}" font-size="${object.fontSizePt * 1.35}"${object.bold ? ' font-weight="700"' : ''}${object.italic ? ' font-style="italic"' : ''} letter-spacing="${object.letterSpacingPt}" fill="${object.textColour}">${escapeXml(line)}</text>`,
      );
    });
    body = `<rect width="${width}" height="${height}" fill="${fill}"${stroke}/>${double}${texts.join('')}`;
  }
  const reflection =
    object.effect === 'reflection'
      ? `<g opacity="0.25" transform="translate(0 ${height * 2 + 4}) scale(1 -1)">${body}</g>`
      : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(object.text.slice(0, 80))}"><defs>${grad}${filter}</defs><g${filterAttr}>${body}</g>${reflection}</svg>`;
}
