import { normalizeDocumentShape } from './normalize-document-shape';
import { type DocumentShape, SHAPE_STYLES } from './shapes';

export function applyShapeStyle(shape: DocumentShape, styleId: string): DocumentShape {
  const style = SHAPE_STYLES.find((entry) => entry.id === styleId);
  if (!style) return normalizeDocumentShape({ ...shape, styleId: '' });
  return normalizeDocumentShape({
    ...shape,
    styleId: style.id,
    fill: style.fill,
    fillKind: shape.kind === 'icon' ? 'none' : style.fillKind,
    gradientTo: style.gradientTo,
    outline: style.outline,
    outlineWidthPt: style.outlineWidthPt,
    effect: style.effect,
  });
}
