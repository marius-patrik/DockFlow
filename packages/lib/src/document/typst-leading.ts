import type { ParagraphFormat } from '@dockflow/lib/document/paragraph-format';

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
