import { parseAspectRatio } from './parse-aspect-ratio';
import type { CropPreset } from './video-display';
import { clamp } from './video-display-clamp';

export function cropValue(preset: CropPreset, custom: number): number | null {
  if (preset === 'none') return null;
  if (preset === 'custom') return clamp(custom, 0.1, 10, 16 / 9);
  return parseAspectRatio(preset);
}
