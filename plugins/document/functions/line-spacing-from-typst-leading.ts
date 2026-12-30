import type { ParagraphFormat } from './paragraph-format';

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
