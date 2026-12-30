import { WORDART_STYLES } from './slide-comments-text';
import type { SlideShape } from './slide-model';

export function applyWordArt(shape: SlideShape, styleId: string): SlideShape {
  const style = WORDART_STYLES.find((s) => s.id === styleId);
  if (!style) return shape;
  return {
    ...shape,
    ...style.patch,
    wordArtStyle: style.id,
    fontSize: Math.max(shape.fontSize, 40),
  };
}
