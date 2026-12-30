import { lineSpacingFromTypstLeading } from '@dockflow/plugin-document/functions/line-spacing-from-typst-leading';
import { INDENT_STEP_CM } from '@dockflow/plugin-document/functions/paragraph-format';
import { normalizeStyleId } from '@dockflow/plugin-document/functions/styles';
import { tabStopsFromMarker } from '@dockflow/plugin-document/functions/tab-stops-from-marker';
import { getActiveCatalogue } from './get-active-catalogue';

/**
 * Peel serializer paragraph-format wrappers (#block above/below/inset/
 * sticky/breakable + paragraph marker, #par leading/first-line-indent,
 * #text hyphenate, #align) off one line, returning inner text + attrs.
 * Null when the line carries no wrapper.
 */
export function unwrapParagraphFormat(
  line: string,
): { text: string; attrs: Record<string, unknown> } | null {
  let text = line;
  const attrs: Record<string, unknown> = {};
  let wrapped = false;
  for (;;) {
    const block = /^#block\((.*?)\)\[(.*)\]\s*$/.exec(text);
    if (block) {
      const above = /above:\s*([0-9.]+)pt/.exec(block[1] ?? '');
      const below = /below:\s*([0-9.]+)pt/.exec(block[1] ?? '');
      const inset = /inset:\s*\(left:\s*([0-9.]+)cm/.exec(block[1] ?? '');
      const insetRight = /right:\s*([0-9.]+)cm/.exec(block[1] ?? '');
      const markerIndentLeft = /indent-left=([0-9.]+)/.exec(block[1] ?? '');
      if (above) attrs.spaceBeforePt = Number(above[1]);
      if (below) attrs.spaceAfterPt = Number(below[1]);
      if (markerIndentLeft) attrs.indentLeftCm = Number(markerIndentLeft[1]);
      if (inset) {
        const level = Math.round(
          (Number(inset[1]) - Number(markerIndentLeft?.[1] ?? 0)) / INDENT_STEP_CM,
        );
        if (level > 0) attrs.indentLevel = level;
      }
      if (insetRight) attrs.indentRightCm = Number(insetRight[1]);
      if (/sticky:\s*true/.test(block[1] ?? '')) attrs.keepWithNext = true;
      if (/breakable:\s*false/.test(block[1] ?? '')) attrs.keepLines = true;
      const markerWidow = /widow=(true|false)/.exec(block[1] ?? '');
      if (markerWidow) attrs.widowControl = markerWidow[1] === 'true';
      const markerOutline = /outline=([1-9])/.exec(block[1] ?? '');
      if (markerOutline) attrs.outlineLevel = Number(markerOutline[1]);
      if (block[1]!.includes('suppress-line-numbers=true')) attrs.suppressLineNumbers = true;
      const markerLineBreak = /line-break=(standard|strict)/.exec(block[1] ?? '');
      if (markerLineBreak) attrs.lineBreakRules = markerLineBreak[1];
      if (block[1]!.includes('hanging-punctuation=true')) attrs.hangingPunctuation = true;
      if (block[1]!.includes('latin-wrap=true')) attrs.allowLatinWrap = true;
      const markerTabStops = /tab-stops=([0-9.:a-z,-]+)/.exec(block[1] ?? '');
      if (markerTabStops) attrs.tabStops = tabStopsFromMarker(markerTabStops[1] ?? '');
      const markerDropCap = /drop-cap=(dropped|in-margin):([0-9]+):([0-9.]+):([^\s;]*)/.exec(
        block[1] ?? '',
      );
      if (markerDropCap) {
        attrs.dropCapMode = markerDropCap[1];
        attrs.dropCapLines = Number(markerDropCap[2]);
        attrs.dropCapDistanceCm = Number(markerDropCap[3]);
        if (markerDropCap[4]) attrs.dropCapFont = decodeURIComponent(markerDropCap[4]);
      }
      const fill = /fill:\s*rgb\("(#[0-9a-fA-F]{6})"\)/.exec(block[1] ?? '');
      if (fill) attrs.shadingColor = fill[1]!.toLowerCase();
      const strokeSide =
        /(top|right|bottom|left):\s*\(paint:\s*rgb\("(#[0-9a-fA-F]{6})"\),\s*thickness:\s*([0-9.]+)pt(?:,\s*dash:\s*"(dashed|dotted|solid)")?\)/.exec(
          block[1] ?? '',
        );
      const strokeAll =
        /stroke:\s*\(paint:\s*rgb\("(#[0-9a-fA-F]{6})"\),\s*thickness:\s*([0-9.]+)pt(?:,\s*dash:\s*"(dashed|dotted|solid)")?\)/.exec(
          block[1] ?? '',
        );
      if (strokeSide) {
        attrs.borderPreset = strokeSide[1];
        attrs.borderColor = strokeSide[2]!.toLowerCase();
        attrs.borderWidthPt = Number(strokeSide[3]);
        attrs.borderStyle = strokeSide[4] ?? 'solid';
      } else if (strokeAll) {
        attrs.borderPreset = 'all';
        attrs.borderColor = strokeAll[1]!.toLowerCase();
        attrs.borderWidthPt = Number(strokeAll[2]);
        attrs.borderStyle = strokeAll[3] ?? 'solid';
      }
      if (block[1]!.includes('border-style: double')) attrs.borderStyle = 'double';
      text = block[2] ?? '';
      wrapped = true;
      continue;
    }
    const par = /^#par\((.*?)\)\[(.*)\]\s*$/.exec(text);
    if (par) {
      const leading = /leading:\s*([0-9.]+)(em|pt)/.exec(par[1] ?? '');
      if (leading) {
        Object.assign(
          attrs,
          lineSpacingFromTypstLeading(Number(leading[1]), leading[2] as 'em' | 'pt'),
        );
      }
      const firstLine = /first-line-indent:\s*(-?[0-9.]+)cm/.exec(par[1] ?? '');
      if (firstLine) attrs.firstLineIndentCm = Number(firstLine[1]);
      text = par[2] ?? '';
      if (text.startsWith('/* distributed-align */')) {
        attrs.distributedAlign = true;
        attrs.textAlign = 'justify';
        text = text.slice('/* distributed-align */'.length);
      } else if (/justify:\s*true/.test(par[1] ?? '')) {
        attrs.textAlign = 'justify';
      }
      wrapped = true;
      continue;
    }
    const direction = /^#text\(dir:\s*(ltr|rtl)\)\[(.*)\]\s*$/.exec(text);
    if (direction) {
      attrs.textDirection = direction[1];
      text = direction[2] ?? '';
      wrapped = true;
      continue;
    }
    const hyphenate = /^#text\(hyphenate:\s*false\)\[(.*)\]\s*$/.exec(text);
    if (hyphenate) {
      attrs.dontHyphenate = true;
      text = hyphenate[1] ?? '';
      wrapped = true;
      continue;
    }
    const styled = /^#dockflow-style-([a-z0-9-]+)\[(.*)\]\s*$/.exec(text);
    if (styled) {
      const styleId = normalizeStyleId(styled[1], 'paragraph', getActiveCatalogue());
      if (styleId) attrs.styleId = styleId;
      text = styled[2] ?? '';
      wrapped = true;
      continue;
    }
    const align = /^#align\((center|right|justify)\)\[(.*)\]\s*$/.exec(text);
    if (align) {
      attrs.textAlign = align[1];
      text = align[2] ?? '';
      wrapped = true;
      continue;
    }
    break;
  }
  return wrapped ? { text, attrs } : null;
}
