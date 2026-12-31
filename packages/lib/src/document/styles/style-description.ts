import { documentStyle } from '@dockflow/lib/document/styles/document-style';
import type { ResolvedDocumentStyle } from '@dockflow/lib/document/styles/document-styles';

/** Human readout lines for the Style inspector / Reveal formatting. */
export function styleDescription(resolved: ResolvedDocumentStyle): string[] {
  const { character, paragraph } = resolved;
  const lines: string[] = [];
  const font: string[] = [];
  if (character.format.fontFamily) font.push(character.format.fontFamily);
  if (character.format.fontSizePt) font.push(`${character.format.fontSizePt}pt`);
  if (character.bold) font.push('bold');
  if (character.italic) font.push('italic');
  if (character.underline) font.push('underline');
  if (character.allCaps) font.push('all caps');
  if (character.smallCaps) font.push('small caps');
  if (character.color) font.push(`colour ${character.color}`);
  if (font.length) lines.push(`Font: ${font.join(', ')}`);
  if (resolved.style.kind === 'paragraph') {
    const para: string[] = [];
    if (resolved.textAlign) para.push(`align ${resolved.textAlign}`);
    if (paragraph.lineSpacingMultiple) para.push(`line spacing ${paragraph.lineSpacingMultiple}`);
    if (paragraph.spaceBeforePt) para.push(`${paragraph.spaceBeforePt}pt before`);
    if (paragraph.spaceAfterPt) para.push(`${paragraph.spaceAfterPt}pt after`);
    if (paragraph.indentLeftCm) para.push(`left indent ${paragraph.indentLeftCm}cm`);
    if (paragraph.indentRightCm) para.push(`right indent ${paragraph.indentRightCm}cm`);
    if (paragraph.keepWithNext) para.push('keep with next');
    if (paragraph.outlineLevel) para.push(`outline level ${paragraph.outlineLevel}`);
    if (para.length) lines.push(`Paragraph: ${para.join(', ')}`);
  }
  const basedOn = resolved.style.basedOn ? documentStyle(resolved.style.basedOn)?.name : null;
  if (basedOn) lines.push(`Based on: ${basedOn}`);
  return lines;
}
