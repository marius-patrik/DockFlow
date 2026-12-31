import { aspectValue } from './aspect-value';
import { cropScale } from './crop-scale';
import { cropValue } from './crop-value';
import type { DisplayState, DisplayStyle } from './video-display';

/** CSS for the playback surface; geometry applies live, no restart. */
export function displayStyle(state: DisplayState, nativeAspect: number | null): DisplayStyle {
  const objectFit =
    state.fit === 'fill'
      ? 'cover'
      : state.fit === 'stretch'
        ? 'fill'
        : state.fit === 'original'
          ? 'none'
          : 'contain';
  let scaleX = state.zoom;
  let scaleY = state.zoom;
  const native = nativeAspect && nativeAspect > 0 ? nativeAspect : 16 / 9;
  const aspect = aspectValue(state.aspect, state.customAspect);
  if (aspect) {
    // Area-preserving squeeze/stretch to the requested display aspect.
    scaleX *= Math.sqrt(aspect / native);
    scaleY *= Math.sqrt(native / aspect);
  }
  const crop = cropValue(state.crop, state.customCrop);
  if (crop && !state.cropRect) {
    const factor = cropScale(native, crop);
    scaleX *= factor;
    scaleY *= factor;
  }
  let translateX = state.panX * 50;
  let translateY = state.panY * 50;
  if (state.cropRect) {
    const rect = state.cropRect;
    scaleX /= rect.width;
    scaleY /= rect.height;
    translateX += (0.5 - (rect.x + rect.width / 2)) * 100 * (state.zoom / rect.width) * rect.width;
    translateY +=
      (0.5 - (rect.y + rect.height / 2)) * 100 * (state.zoom / rect.height) * rect.height;
  }
  if (state.flipHorizontal) scaleX = -scaleX;
  if (state.flipVertical) scaleY = -scaleY;
  const parts = [
    `translate(${translateX.toFixed(3)}%, ${translateY.toFixed(3)}%)`,
    state.rotation ? `rotate(${state.rotation}deg)` : '',
    `scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`,
  ].filter(Boolean);
  return { objectFit, transform: parts.join(' ') };
}
