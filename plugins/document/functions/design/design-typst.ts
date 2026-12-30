import type { DocumentDesign } from '@dockflow/lib/document-types';
import { rgb } from './rgb';

/**
 * Typst lines realising the design in export: text/heading/link
 * colours and fonts, paragraph spacing, and — when printBackground
 * is on — page fill, watermark and border as page background
 * content. `escapeText` escapes watermark text for Typst markup.
 */
export function designTypst(
  design: DocumentDesign,
  escapeText: (text: string) => string,
): string[] {
  const lines: string[] = [
    `#set text(fill: ${rgb(design.colours.text)})`,
    `#show heading: set text(font: "${design.fonts.heading.replace(/"/g, '')}", fill: ${rgb(design.colours.accent1)})`,
    `#show link: set text(fill: ${rgb(design.colours.hyperlink)})`,
    `#set par(leading: ${Math.max(0.3, design.defaults.lineSpacing * 0.65).toFixed(2)}em, spacing: ${design.defaults.spaceAfterPt}pt)`,
  ];
  if (!design.printBackground) return lines;
  const background = design.pageBackground;
  const backgroundContent: string[] = [];
  if (background.kind === 'gradient') {
    backgroundContent.push(
      `#rect(width: 100%, height: 100%, fill: gradient.linear(${rgb(background.colour)}, ${rgb(background.colour2)}, angle: ${background.angle}deg))`,
    );
  } else if (background.kind === 'picture' && background.picture.startsWith('data:image/')) {
    // Picture backgrounds export as the fill colour; the image bytes
    // stay in the document state (Typst needs a file, not a data URL).
    backgroundContent.push(`#rect(width: 100%, height: 100%, fill: ${rgb(background.colour)})`);
  } else if (background.kind !== 'none') {
    backgroundContent.push(`#rect(width: 100%, height: 100%, fill: ${rgb(background.colour)})`);
  }
  const watermark = design.watermark;
  if (watermark.kind === 'text' && watermark.text.trim()) {
    const rotate = watermark.layout === 'diagonal' ? 'rotate(-45deg)' : 'rotate(0deg)';
    backgroundContent.push(
      `#align(center + horizon, ${rotate}[#text(font: "${watermark.fontFamily.replace(/"/g, '')}", size: ${watermark.sizePt}pt, fill: ${rgb(watermark.colour)}.transparentize(${Math.round((1 - watermark.opacity) * 100)}%))[${escapeText(watermark.text)}]])`,
    );
  }
  const border = design.pageBorder;
  if (border.style !== 'none') {
    const dash =
      border.style === 'dashed'
        ? ', dash: "dashed"'
        : border.style === 'dotted' || border.style === 'art'
          ? ', dash: "dotted"'
          : '';
    const frame = (offset: number) =>
      `place(dx: ${offset}pt, dy: ${offset}pt, rect(width: 100% - ${offset * 2}pt, height: 100% - ${offset * 2}pt, stroke: (paint: ${rgb(border.colour)}, thickness: ${border.widthPt}pt${dash})))`;
    const frames = [frame(border.offsetPt)];
    if (border.style === 'double') frames.push(frame(border.offsetPt + 4));
    // First-page-only borders gate on the physical page counter;
    // section borders apply to the (single) section, i.e. all pages.
    backgroundContent.push(
      border.applyTo === 'first'
        ? `#context if counter(page).get().first() == 1 { ${frames.join('; ')} }`
        : `#${frames.join('; #')}`,
    );
  }
  if (backgroundContent.length) {
    // The background content block is code mode: no leading #.
    const code = backgroundContent.map((piece) => piece.replace(/^#/, '')).join('; ');
    lines.push(`#set page(background: { ${code} })`);
  }
  return lines;
}
