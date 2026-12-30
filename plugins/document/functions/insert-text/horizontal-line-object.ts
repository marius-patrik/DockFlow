import { HORIZONTAL_LINE_STYLES } from './building-block-types';
import { newTextObjectId } from './new-text-object-id';
import { normalizeTextObject } from './normalize-text-object';
import type { DocumentTextObject } from './text-object-types';

export function horizontalLineObject(styleId = 'solid'): DocumentTextObject {
  const style =
    HORIZONTAL_LINE_STYLES.find((item) => item.id === styleId) ?? HORIZONTAL_LINE_STYLES[0];
  return normalizeTextObject({
    id: newTextObjectId('textbox'),
    kind: 'textbox',
    text: '',
    widthCm: 16,
    heightCm: 0.3,
    fillKind: 'solid',
    fill: style.colour,
    gradientTo: style.colour,
    outline: style.colour,
    outlineWidthPt: style.widthPt,
    outlineDash:
      style.id === 'double'
        ? 'double'
        : style.id === 'dashed'
          ? 'dashed'
          : style.id === 'dotted'
            ? 'dotted'
            : 'solid',
    marginTopCm: 0,
    marginBottomCm: 0,
    marginLeftCm: 0,
    marginRightCm: 0,
  });
}
