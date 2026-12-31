import { aspectValue } from './aspect-value';
import { cropValue } from './crop-value';
import type { DisplayState } from './video-display';

/** Geometry as ffmpeg filters for snapshot stills (crop/rotate/flip). */
export function geometryFilters(state: DisplayState): string[] {
  const f: string[] = [];
  if (state.cropRect) {
    const rect = state.cropRect;
    f.push(
      `crop=iw*${rect.width.toFixed(4)}:ih*${rect.height.toFixed(4)}:iw*${rect.x.toFixed(4)}:ih*${rect.y.toFixed(4)}`,
    );
  } else {
    const crop = cropValue(state.crop, state.customCrop);
    if (crop) {
      f.push(`crop='min(iw,ih*${crop.toFixed(4)})':'min(ih,iw/${crop.toFixed(4)})'`);
    }
  }
  if (state.rotation === 90) f.push('transpose=1');
  if (state.rotation === 180) f.push('hflip', 'vflip');
  if (state.rotation === 270) f.push('transpose=2');
  if (state.flipHorizontal) f.push('hflip');
  if (state.flipVertical) f.push('vflip');
  const aspect = aspectValue(state.aspect, state.customAspect);
  if (aspect) f.push(`setdar=${aspect.toFixed(4)}`);
  return f;
}
