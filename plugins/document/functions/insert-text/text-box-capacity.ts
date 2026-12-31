import type { DocumentTextObject } from './text-object-types';

/** Estimated character capacity of one box (linked-flow estimate). */
export function textBoxCapacity(object: DocumentTextObject): number {
  const usableWidth =
    object.widthCm -
    object.marginLeftCm -
    object.marginRightCm -
    (object.columns - 1) * object.columnGapCm;
  const columnWidth = Math.max(0.5, usableWidth / object.columns);
  // ~0.5 em average glyph advance; 1pt = 0.0353cm.
  const charsPerLine = Math.max(1, Math.floor(columnWidth / (object.fontSizePt * 0.0176)));
  const usableHeight = Math.max(0.3, object.heightCm - object.marginTopCm - object.marginBottomCm);
  const lines = Math.max(1, Math.floor(usableHeight / (object.fontSizePt * 0.045)));
  return charsPerLine * lines * object.columns;
}
