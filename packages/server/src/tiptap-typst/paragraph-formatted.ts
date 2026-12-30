import type { TiptapNode } from '@dockflow/lib/document-types';
import { borderSides } from '@dockflow/plugin-document/functions/border-sides';
import { normalizeParagraphFormat } from '@dockflow/plugin-document/functions/normalize-paragraph-format';
import { INDENT_STEP_CM } from '@dockflow/plugin-document/functions/paragraph-format';
import { tabStopsToMarker } from '@dockflow/plugin-document/functions/tab-stops-to-marker';
import { typstLeading } from '@dockflow/plugin-document/functions/typst-leading';
import { aligned } from './aligned';

/** Wrap a block body in its paragraph format (line spacing, space
 * before/after, indents, keep/widow/page-break controls) as Typst
 * par/block calls; inverse is unwrapParagraphFormat below. Fields
 * Typst cannot express (widow control, outline level, suppress line
 * numbers, dialog left indent vs indent steps) ride a marker comment
 * in the block args, like double border style. */
export function paragraphFormatted(node: TiptapNode, body: string): string {
  const format = normalizeParagraphFormat(node.attrs);
  let out =
    format.distributedAlign && node.attrs?.textAlign === 'justify' ? body : aligned(node, body);
  if (format.distributedAlign) {
    // Typst justifies every line except the last; distributed also
    // stretches the last line, which rides the marker.
    out = `#par(justify: true)[/* distributed-align */${out}]`;
  }
  if (format.dontHyphenate) out = `#text(hyphenate: false)[${out}]`;
  if (format.textDirection) out = `#text(dir: ${format.textDirection})[${out}]`;
  const parArgs: string[] = [];
  const leading = typstLeading(format);
  if (leading) parArgs.push(`leading: ${leading}`);
  if (format.firstLineIndentCm) {
    parArgs.push(`first-line-indent: ${format.firstLineIndentCm.toFixed(2)}cm`);
  }
  if (parArgs.length) out = `#par(${parArgs.join(', ')})[${out}]`;
  const blockArgs: string[] = [];
  const blockMarkers: string[] = [];
  if (format.spaceBeforePt) blockArgs.push(`above: ${format.spaceBeforePt}pt`);
  if (format.spaceAfterPt) blockArgs.push(`below: ${format.spaceAfterPt}pt`);
  if (format.shadingColor) blockArgs.push(`fill: rgb("${format.shadingColor}")`);
  const sides = borderSides(format.borderPreset);
  if (sides.length) {
    const dash =
      format.borderStyle && format.borderStyle !== 'solid'
        ? `, dash: "${format.borderStyle === 'double' ? 'solid' : format.borderStyle}"`
        : '';
    const stroke = `(paint: rgb("${format.borderColor ?? '#000000'}"), thickness: ${format.borderWidthPt ?? 0.5}pt${dash})`;
    blockArgs.push(
      sides.length === 4
        ? `stroke: ${stroke}`
        : `stroke: (${sides.map((side) => `${side}: ${stroke}`).join(', ')})`,
    );
    if (format.borderStyle === 'double') blockMarkers.push('border-style: double');
  }
  if (format.keepWithNext) blockArgs.push('sticky: true');
  if (format.keepLines) blockArgs.push('breakable: false');
  const insetParts: string[] = [];
  const insetLeftCm = (format.indentLevel ?? 0) * INDENT_STEP_CM + (format.indentLeftCm ?? 0);
  if (insetLeftCm) insetParts.push(`left: ${insetLeftCm.toFixed(2)}cm`);
  if (format.indentRightCm) insetParts.push(`right: ${format.indentRightCm.toFixed(2)}cm`);
  if (format.shadingColor || sides.length) insetParts.push('rest: 6pt');
  if (insetParts.length) blockArgs.push(`inset: (${insetParts.join(', ')})`);
  const marker: string[] = [];
  if (format.indentLeftCm) marker.push(`indent-left=${format.indentLeftCm.toFixed(2)}`);
  if (format.widowControl !== null) marker.push(`widow=${format.widowControl}`);
  if (format.outlineLevel) marker.push(`outline=${format.outlineLevel}`);
  if (format.suppressLineNumbers) marker.push('suppress-line-numbers=true');
  if (format.lineBreakRules) marker.push(`line-break=${format.lineBreakRules}`);
  if (format.hangingPunctuation) marker.push('hanging-punctuation=true');
  if (format.allowLatinWrap) marker.push('latin-wrap=true');
  if (format.tabStops?.length) marker.push(`tab-stops=${tabStopsToMarker(format.tabStops)}`);
  if (format.dropCapMode) {
    marker.push(
      `drop-cap=${format.dropCapMode}:${format.dropCapLines ?? 3}:${format.dropCapDistanceCm ?? 0.25}:${encodeURIComponent(format.dropCapFont ?? '')}`,
    );
  }
  if (marker.length) blockMarkers.push(`paragraph: ${marker.join('; ')}`);
  if (blockArgs.length || blockMarkers.length) {
    const markers = blockMarkers.map((entry) => ` /* ${entry} */`).join('');
    out = `#block(${blockArgs.join(', ')}${markers})[${out}]`;
  }
  if (format.columnBreakBefore) out = `#colbreak()\n${out}`;
  if (format.pageBreakBefore) out = `#pagebreak()\n${out}`;
  return out;
}
