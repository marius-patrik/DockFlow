import { normalizeTabStops } from '@dockflow/lib/document/normalize-tab-stops';
import {
  BORDER_PRESETS,
  BORDER_STYLES,
  type BorderPreset,
  type BorderStyle,
  MAX_INDENT_LEVEL,
  type ParagraphFormat,
} from '@dockflow/lib/document/paragraph-format';
import { finiteIn } from '@dockflow/lib/document/paragraph-format-finite-in';

function hexColour(v: unknown): string | null {
  return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null;
}

function boolOrNull(value: unknown): boolean | null {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return null;
}

/** Validate/clamp raw node attrs into a ParagraphFormat. */
export function normalizeParagraphFormat(
  attrs: Record<string, unknown> | undefined,
): ParagraphFormat {
  const mode = attrs?.lineSpacingMode;
  return {
    lineSpacingMode: mode === 'multiple' || mode === 'exact' || mode === 'atLeast' ? mode : null,
    lineSpacingMultiple: finiteIn(attrs?.lineSpacingMultiple, 0.5, 5),
    lineSpacingPt: finiteIn(attrs?.lineSpacingPt, 1, 200),
    spaceBeforePt: finiteIn(attrs?.spaceBeforePt, 0, 200),
    spaceAfterPt: finiteIn(attrs?.spaceAfterPt, 0, 200),
    indentLevel: (() => {
      const level = finiteIn(attrs?.indentLevel, 0, MAX_INDENT_LEVEL);
      return level === null ? null : Math.round(level);
    })(),
    shadingColor: hexColour(attrs?.shadingColor),
    borderPreset: BORDER_PRESETS.includes(attrs?.borderPreset as BorderPreset)
      ? (attrs?.borderPreset as BorderPreset)
      : null,
    borderColor: hexColour(attrs?.borderColor),
    borderWidthPt: finiteIn(attrs?.borderWidthPt, 0.25, 6),
    borderStyle: BORDER_STYLES.includes(attrs?.borderStyle as BorderStyle)
      ? (attrs?.borderStyle as BorderStyle)
      : null,
    indentLeftCm: finiteIn(attrs?.indentLeftCm, 0, 10),
    indentRightCm: finiteIn(attrs?.indentRightCm, 0, 10),
    firstLineIndentCm: finiteIn(attrs?.firstLineIndentCm, -5, 5),
    keepWithNext: boolOrNull(attrs?.keepWithNext),
    keepLines: boolOrNull(attrs?.keepLines),
    widowControl: boolOrNull(attrs?.widowControl),
    pageBreakBefore: boolOrNull(attrs?.pageBreakBefore),
    columnBreakBefore: boolOrNull(attrs?.columnBreakBefore),
    outlineLevel: (() => {
      const level = finiteIn(attrs?.outlineLevel, 1, 9);
      return level === null ? null : Math.round(level);
    })(),
    dontHyphenate: boolOrNull(attrs?.dontHyphenate),
    suppressLineNumbers: boolOrNull(attrs?.suppressLineNumbers),
    textDirection:
      attrs?.textDirection === 'ltr' || attrs?.textDirection === 'rtl' ? attrs.textDirection : null,
    distributedAlign: boolOrNull(attrs?.distributedAlign),
    lineBreakRules:
      attrs?.lineBreakRules === 'standard' || attrs?.lineBreakRules === 'strict'
        ? attrs.lineBreakRules
        : null,
    hangingPunctuation: boolOrNull(attrs?.hangingPunctuation),
    allowLatinWrap: boolOrNull(attrs?.allowLatinWrap),
    tabStops: normalizeTabStops(attrs?.tabStops),
    dropCapMode:
      attrs?.dropCapMode === 'dropped' || attrs?.dropCapMode === 'in-margin'
        ? attrs.dropCapMode
        : null,
    dropCapLines: (() => {
      const lines = finiteIn(attrs?.dropCapLines, 1, 10);
      return lines === null ? null : Math.round(lines);
    })(),
    dropCapDistanceCm: finiteIn(attrs?.dropCapDistanceCm, 0, 2),
    dropCapFont:
      typeof attrs?.dropCapFont === 'string' && attrs.dropCapFont.trim()
        ? attrs.dropCapFont.trim().slice(0, 100)
        : null,
  };
}
