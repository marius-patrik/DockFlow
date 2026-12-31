import { borderSides } from '@dockflow/lib/document/border-sides';
import { INDENT_STEP_CM, type ParagraphFormat } from '@dockflow/lib/document/paragraph-format';

/** Inline CSS for the editor rendering of a paragraph format. */
export function paragraphFormatStyle(format: ParagraphFormat): string {
  const parts: string[] = [];
  if (format.lineSpacingMode === 'multiple' && format.lineSpacingMultiple !== null) {
    parts.push(`line-height: ${format.lineSpacingMultiple}`);
  } else if (format.lineSpacingMode === 'exact' && format.lineSpacingPt !== null) {
    parts.push(`line-height: ${format.lineSpacingPt}pt`);
  } else if (format.lineSpacingMode === 'atLeast' && format.lineSpacingPt !== null) {
    parts.push(`line-height: max(1.65em, ${format.lineSpacingPt}pt)`);
  }
  if (format.spaceBeforePt !== null) parts.push(`margin-top: ${format.spaceBeforePt}pt`);
  if (format.spaceAfterPt !== null) parts.push(`margin-bottom: ${format.spaceAfterPt}pt`);
  const marginLeftCm = (format.indentLevel ?? 0) * INDENT_STEP_CM + (format.indentLeftCm ?? 0);
  if (marginLeftCm) parts.push(`margin-left: ${marginLeftCm.toFixed(2)}cm`);
  if (format.indentRightCm) parts.push(`margin-right: ${format.indentRightCm.toFixed(2)}cm`);
  if (format.firstLineIndentCm) {
    parts.push(`text-indent: ${format.firstLineIndentCm.toFixed(2)}cm`);
  }
  if (format.pageBreakBefore) parts.push('break-before: page');
  if (format.columnBreakBefore) parts.push('break-before: column');
  if (format.keepWithNext) parts.push('break-after: avoid');
  if (format.keepLines) parts.push('break-inside: avoid');
  if (format.widowControl !== null) {
    parts.push(format.widowControl ? 'widows: 2; orphans: 2' : 'widows: 1; orphans: 1');
  }
  if (format.dontHyphenate) parts.push('hyphens: none');
  if (format.textDirection) parts.push(`direction: ${format.textDirection}`);
  if (format.distributedAlign) {
    parts.push('text-align: justify', 'text-align-last: justify', 'text-justify: distribute');
  }
  if (format.lineBreakRules) {
    parts.push(`line-break: ${format.lineBreakRules === 'strict' ? 'strict' : 'normal'}`);
  }
  if (format.hangingPunctuation) parts.push('hanging-punctuation: allow-end');
  if (format.allowLatinWrap) parts.push('word-break: break-all', 'overflow-wrap: anywhere');
  if (format.tabStops?.length) {
    // CSS has one uniform tab width; the first custom stop is the
    // closest rendering (alignment/leader ride the stored stops).
    parts.push(`tab-size: ${format.tabStops[0]!.positionCm.toFixed(2)}cm`);
  }
  if (format.shadingColor) parts.push(`background-color: ${format.shadingColor}`);
  const sides = borderSides(format.borderPreset);
  if (sides.length) {
    const border = `${format.borderWidthPt ?? 0.5}pt ${format.borderStyle ?? 'solid'} ${format.borderColor ?? '#000000'}`;
    for (const side of sides) parts.push(`border-${side}: ${border}`);
  }
  if (format.shadingColor || sides.length) parts.push('padding: 4pt 6pt');
  if (format.dropCapMode) {
    // Drop cap: document.css ::first-letter rules read these vars.
    parts.push(`--drop-cap-lines: ${format.dropCapLines ?? 3}`);
    parts.push(`--drop-cap-distance: ${format.dropCapDistanceCm ?? 0.25}cm`);
    if (format.dropCapFont) parts.push(`--drop-cap-font: ${format.dropCapFont}`);
  }
  return parts.join('; ');
}
