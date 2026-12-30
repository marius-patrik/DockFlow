import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { CONVERTIBLE_KINDS } from '@dockflow/plugin-slide/functions/slide-paragraph';

export function canConvertToSmartArt(shape: SlideShape): boolean {
  return CONVERTIBLE_KINDS.includes(shape.kind) && shape.text.trim().length > 0;
}
