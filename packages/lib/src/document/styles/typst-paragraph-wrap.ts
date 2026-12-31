import type { ResolvedDocumentStyle } from '@dockflow/lib/document/styles/document-styles';
import { typstLeading } from '@dockflow/lib/document/typst-leading';

/** Paragraph-level Typst wrapping (align/par/block) for a style. */
export function typstParagraphWrap(resolved: ResolvedDocumentStyle, body: string): string {
  let out = body;
  if (resolved.textAlign && resolved.textAlign !== 'justify') {
    out = `#align(${resolved.textAlign})[${out}]`;
  }
  const parArgs: string[] = [];
  const leading = typstLeading(resolved.paragraph);
  if (leading) parArgs.push(`leading: ${leading}`);
  if (resolved.textAlign === 'justify') parArgs.push('justify: true');
  if (resolved.paragraph.firstLineIndentCm) {
    parArgs.push(`first-line-indent: ${resolved.paragraph.firstLineIndentCm.toFixed(2)}cm`);
  }
  if (parArgs.length) out = `#par(${parArgs.join(', ')})[${out}]`;
  const blockArgs: string[] = [];
  if (resolved.paragraph.spaceBeforePt) {
    blockArgs.push(`above: ${resolved.paragraph.spaceBeforePt}pt`);
  }
  if (resolved.paragraph.spaceAfterPt) {
    blockArgs.push(`below: ${resolved.paragraph.spaceAfterPt}pt`);
  }
  if (resolved.paragraph.keepWithNext) blockArgs.push('sticky: true');
  const inset: string[] = [];
  if (resolved.paragraph.indentLeftCm) {
    inset.push(`left: ${resolved.paragraph.indentLeftCm.toFixed(2)}cm`);
  }
  if (resolved.paragraph.indentRightCm) {
    inset.push(`right: ${resolved.paragraph.indentRightCm.toFixed(2)}cm`);
  }
  if (inset.length) blockArgs.push(`inset: (${inset.join(', ')})`);
  if (resolved.paragraph.borderPreset === 'top' && resolved.paragraph.borderColor) {
    blockArgs.push(
      `stroke: (top: (paint: rgb("${resolved.paragraph.borderColor}"), thickness: ${resolved.paragraph.borderWidthPt ?? 0.5}pt))`,
    );
    if (!inset.length) blockArgs.push('inset: (top: 6pt)');
  }
  if (blockArgs.length) out = `#block(${blockArgs.join(', ')})[${out}]`;
  return out;
}
