import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

/** CSS line-height for the spacing mode; exact/atLeast need fontScale. */
export function lineSpacingCss(shape: SlideShape, fontScale: number): string | number {
  if (shape.lineSpacingMode === 'multiple') return shape.lineHeight;
  const px = shape.lineSpacingPt * fontScale;
  // atLeast: at least the pt value, more when the font needs it.
  return shape.lineSpacingMode === 'exact'
    ? `${px}px`
    : `max(${px}px, ${shape.fontSize * fontScale * 1.2}px)`;
}
