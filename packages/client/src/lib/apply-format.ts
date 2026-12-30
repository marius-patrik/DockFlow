import type { SlideFormatPaint } from './slide-clipboard';
import type { SlideShape } from './slide-model';

export function applyFormat(shape: SlideShape, paint: SlideFormatPaint): SlideShape {
  return { ...shape, ...paint };
}
