import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export function mediaSizeEstimate(shape: SlideShape): number {
  const src = shape.mediaSource;
  if (src.startsWith('data:')) {
    const b64 = src.slice(src.indexOf(',') + 1);
    return Math.floor((b64.length * 3) / 4);
  }
  return 0;
}
