import { BUILTIN_GRAPHIC_STYLES } from './appearance';
import type { GraphicStyle, VectorDocument } from './model';

export function allGraphicStyles(doc: VectorDocument): GraphicStyle[] {
  return [...BUILTIN_GRAPHIC_STYLES, ...doc.graphicStyles];
}
