import { iconDefinition } from '../icon-definition';
import { escapeXml } from './escape-xml';
import { normalizeSmartArt } from './normalize-smart-art';
import { shade } from './shade';
import { smartArtGeometry } from './smart-art-geometry';
import { type DocumentSmartArt, SMARTART_COLOUR_SCHEMES } from './smartart-model';
import { wrappedLines } from './wrapped-lines';

export function smartArtSvg(input: DocumentSmartArt): string {
  const graphic = normalizeSmartArt(input);
  const geometry = smartArtGeometry(graphic);
  const scheme =
    SMARTART_COLOUR_SCHEMES.find((entry) => entry.id === graphic.colourSchemeId) ??
    SMARTART_COLOUR_SCHEMES[0]!;
  const polished = graphic.styleId === 'polished' || graphic.styleId === 'intense';
  const outlineOnly = graphic.styleId === 'outline';
  const defs = polished
    ? `<defs>${scheme.colours
        .map(
          (entry, i) =>
            `<linearGradient id="sa-grad-${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(entry.fill, 1.18)}"/><stop offset="1" stop-color="${shade(entry.fill, 0.82)}"/></linearGradient>`,
        )
        .join(
          '',
        )}<filter id="sa-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="3" dy="4" stdDeviation="4" flood-opacity="0.3"/></filter><marker id="sa-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M1 1 L9 5 L1 9 Z" fill="#595959"/></marker></defs>`
    : `<defs><marker id="sa-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M1 1 L9 5 L1 9 Z" fill="#595959"/></marker></defs>`;
  const connectorSvg = geometry.connectors
    .map(
      (entry) =>
        `<line x1="${entry.x1}" y1="${entry.y1}" x2="${entry.x2}" y2="${entry.y2}" stroke="#595959" stroke-width="3"${entry.arrow ? ' marker-end="url(#sa-arrow)"' : ''}/>`,
    )
    .join('');
  const nodeSvg = geometry.nodes
    .map((entry) => {
      const item = graphic.items[entry.itemIndex]!;
      const paletteIndex = entry.itemIndex % scheme.colours.length;
      const palette = scheme.colours[paletteIndex]!;
      const fill = outlineOnly
        ? '#ffffff'
        : polished
          ? `url(#sa-grad-${paletteIndex})`
          : palette.fill;
      const stroke = outlineOnly ? palette.fill : palette.outline;
      const strokeWidth = graphic.styleId === 'intense' ? 5 : outlineOnly ? 4 : 2.5;
      const common = `fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"${polished ? ' filter="url(#sa-shadow)"' : ''}`;
      let shapeSvg: string;
      if (entry.shape === 'circle') {
        shapeSvg = `<ellipse cx="${entry.x + entry.w / 2}" cy="${entry.y + entry.h / 2}" rx="${entry.w / 2}" ry="${entry.h / 2}" ${common}/>`;
      } else if (entry.shape === 'chevron') {
        const notch = Math.min(42, entry.w * 0.24);
        const points = [
          [entry.x, entry.y],
          [entry.x + entry.w - notch, entry.y],
          [entry.x + entry.w, entry.y + entry.h / 2],
          [entry.x + entry.w - notch, entry.y + entry.h],
          [entry.x, entry.y + entry.h],
          [entry.x + notch, entry.y + entry.h / 2],
        ]
          .map(([x, y]) => `${x},${y}`)
          .join(' ');
        shapeSvg = `<polygon points="${points}" ${common}/>`;
      } else if (entry.points) {
        shapeSvg = `<polygon points="${entry.points.map(([x, y]) => `${x},${y}`).join(' ')}" ${common}/>`;
      } else {
        shapeSvg = `<rect x="${entry.x}" y="${entry.y}" width="${entry.w}" height="${entry.h}" rx="${entry.shape === 'rounded' ? 18 : 4}" ${common}/>`;
      }
      if (entry.icon) {
        const icon = iconDefinition(item.iconId);
        const scale = (Math.min(entry.w, entry.h) * 0.52) / 24;
        const tx = entry.x + entry.w / 2 - 12 * scale;
        const ty = entry.y + entry.h / 2 - 12 * scale;
        const iconColour = outlineOnly ? palette.fill : palette.text;
        return `${shapeSvg}<path d="${icon.path}" transform="translate(${tx} ${ty}) scale(${scale})" fill="none" stroke="${iconColour}" stroke-width="${2 / scale}" stroke-linecap="round" stroke-linejoin="round"/>`;
      }
      const fontSize = Math.max(20, Math.min(40, entry.h * 0.3, entry.w * 0.16));
      const lines = item.text ? wrappedLines(item.text, entry.w * 0.86, fontSize) : [];
      const firstY = entry.y + entry.h / 2 - ((lines.length - 1) * fontSize * 1.2) / 2;
      const textColour = outlineOnly ? palette.outline : palette.text;
      const textSvg = lines.length
        ? `<text x="${entry.x + entry.w / 2}" y="${firstY}" text-anchor="middle" dominant-baseline="middle" font-size="${fontSize}" font-weight="600" fill="${textColour}">${lines
            .map(
              (line, index) =>
                `<tspan x="${entry.x + entry.w / 2}" dy="${index === 0 ? 0 : fontSize * 1.2}">${escapeXml(line)}</tspan>`,
            )
            .join('')}</text>`
        : '';
      return shapeSvg + textSvg;
    })
    .join('');
  const label =
    graphic.altText ||
    graphic.items
      .map((item) => item.text)
      .filter(Boolean)
      .join(', ');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${geometry.width} ${geometry.height}" role="img" aria-label="${escapeXml(label)}">${defs}${connectorSvg}${nodeSvg}</svg>`;
}
