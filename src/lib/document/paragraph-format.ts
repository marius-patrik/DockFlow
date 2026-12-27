/**
 * Paragraph formatting (Word Home > Paragraph): line spacing, space
 * before/after and indent level, stored as node attrs on paragraph and
 * heading nodes. Pure helpers shared by the editor extension and the
 * server Typst serializer/parser.
 */

export type LineSpacingMode = 'multiple' | 'exact' | 'atLeast';

export interface ParagraphFormat {
  lineSpacingMode: LineSpacingMode | null;
  /** Multiple of single spacing (1, 1.15, 1.5, 2, …). */
  lineSpacingMultiple: number | null;
  /** Exact / at-least line height in points. */
  lineSpacingPt: number | null;
  spaceBeforePt: number | null;
  spaceAfterPt: number | null;
  /** Indent steps of 0.5 inch (Word Increase Indent), 0–8. */
  indentLevel: number | null;
}

export const EMPTY_PARAGRAPH_FORMAT: ParagraphFormat = {
  lineSpacingMode: null,
  lineSpacingMultiple: null,
  lineSpacingPt: null,
  spaceBeforePt: null,
  spaceAfterPt: null,
  indentLevel: null,
};

export const LINE_SPACING_MULTIPLES = [1, 1.15, 1.5, 2, 2.5, 3] as const;
export const SPACE_PRESETS_PT = [0, 6, 12, 18] as const;
/** Word's Add Space Before / After amounts. */
export const ADD_SPACE_BEFORE_PT = 12;
export const ADD_SPACE_AFTER_PT = 12;
export const MAX_INDENT_LEVEL = 8;
export const INDENT_STEP_CM = 1.27;

function finiteIn(value: unknown, min: number, max: number): number | null {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : null;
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
  };
}

export function hasParagraphFormat(format: ParagraphFormat): boolean {
  return Object.values(format).some((value) => value !== null && value !== 0);
}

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
  if (format.indentLevel) {
    parts.push(`margin-left: ${(format.indentLevel * INDENT_STEP_CM).toFixed(2)}cm`);
  }
  return parts.join('; ');
}

/**
 * Typst `par(leading: …)` value for a line spacing. Multiple spacing
 * maps to leading above the single-spaced baseline; exact/at-least
 * carry their point size (at-least is approximated as exact in Typst,
 * which has no at-least leading).
 */
export function typstLeading(format: ParagraphFormat): string | null {
  if (format.lineSpacingMode === 'multiple' && format.lineSpacingMultiple !== null) {
    return `${Number(((format.lineSpacingMultiple - 1) * 1.2).toFixed(3))}em`;
  }
  if (
    (format.lineSpacingMode === 'exact' || format.lineSpacingMode === 'atLeast') &&
    format.lineSpacingPt !== null
  ) {
    return `${format.lineSpacingPt}pt`;
  }
  return null;
}

/** Inverse of typstLeading for the serializer's own output. */
export function lineSpacingFromTypstLeading(
  value: number,
  unit: 'em' | 'pt',
): Pick<ParagraphFormat, 'lineSpacingMode' | 'lineSpacingMultiple' | 'lineSpacingPt'> {
  if (unit === 'pt') {
    return { lineSpacingMode: 'exact', lineSpacingMultiple: null, lineSpacingPt: value };
  }
  return {
    lineSpacingMode: 'multiple',
    lineSpacingMultiple: Number((1 + value / 1.2).toFixed(2)),
    lineSpacingPt: null,
  };
}
