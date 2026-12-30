import type { SlideShape } from '@/lib/slide-model';
import { CONVERTIBLE_KINDS } from './slide-paragraph';

export function canConvertToSmartArt(shape: SlideShape): boolean {
  return CONVERTIBLE_KINDS.includes(shape.kind) && shape.text.trim().length > 0;
}
