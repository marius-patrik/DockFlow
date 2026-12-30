import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { paragraphLines } from './paragraph-lines';

/** Rough text-height estimate (inches) for AutoFit shrink/resize. */
export function estimateTextHeightIn(shape: SlideShape): number {
  const charWidthIn = (shape.fontSize * 0.52) / 72;
  const usableW = Math.max(
    0.2,
    (shape.w - shape.marginLeftIn - shape.marginRightIn) / Math.max(1, shape.columns),
  );
  const charsPerLine = Math.max(1, Math.floor(usableW / charWidthIn));
  const lineIn =
    shape.lineSpacingMode === 'multiple'
      ? (shape.fontSize * shape.lineHeight) / 72
      : shape.lineSpacingPt / 72;
  let lines = 0;
  for (const line of paragraphLines(shape)) {
    const indent = line.level * shape.bulletIndentIn + shape.indentLeftIn;
    const effective = Math.max(1, charsPerLine - Math.floor(indent / charWidthIn));
    lines += Math.max(1, Math.ceil(Math.max(1, line.text.length) / effective));
  }
  const spacing = ((shape.spaceBeforePt + shape.spaceAfterPt) / 72) * Math.max(0, lines - 1);
  return lines * lineIn + spacing + shape.marginTopIn + shape.marginBottomIn;
}
