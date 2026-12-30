import { WORDART_STYLES } from '@dockflow/plugin-slide/functions/slide-comments-text';
import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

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
