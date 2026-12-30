import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

/** Break link: drop the source, keep poster/placeholder + settings. */
export function breakMediaLink(shape: SlideShape): SlideShape {
  return { ...shape, mediaSource: '', mediaKind: 'embedded' };
}
