import type { SlideBackgroundFill } from '@dockflow/plugin-slide/functions/slide-model';

/** Solid mirror colour kept on `slide.background` for thumbnails/PPTX. */
export function backgroundMirrorColor(fill: SlideBackgroundFill): string {
  if (fill.kind === 'gradient') return fill.gradientStops[0]?.color ?? fill.color;
  if (fill.kind === 'pattern') return fill.patternBackground;
  return fill.color;
}
