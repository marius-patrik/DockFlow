import type { SlideFormatPaint } from '@dockflow/plugin-slide/functions/slide-clipboard';
import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export function applyFormat(shape: SlideShape, paint: SlideFormatPaint): SlideShape {
  return { ...shape, ...paint };
}
