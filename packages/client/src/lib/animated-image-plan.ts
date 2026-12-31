import { classifyContainer } from './classify-container';
import { extensionOf } from './extension-of';

/* Animated images ------------------------------------------------------- */

export function animatedImagePlan(name: string, loopCount?: number) {
  const { entry } = classifyContainer({ name });
  const loops =
    loopCount === undefined || !Number.isFinite(loopCount)
      ? 0
      : Math.min(1000, Math.max(0, Math.floor(loopCount)));
  return {
    animated: entry?.id === 'animated-image',
    format: entry?.id === 'animated-image' ? extensionOf(name) : null,
    loopCount: loops,
    loopsForever: loops === 0,
    frameStep: true,
    note:
      entry?.id === 'animated-image'
        ? 'Loops as video; frame-by-frame stepping uses the transport.'
        : 'Not an animated GIF/WebP/APNG.',
  };
}
