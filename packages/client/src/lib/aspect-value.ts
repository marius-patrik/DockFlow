import { parseAspectRatio } from './parse-aspect-ratio';
import type { AspectPreset } from './video-display';
import { clamp } from './video-display-clamp';

export function aspectValue(preset: AspectPreset, custom: number): number | null {
  if (preset === 'default') return null;
  if (preset === 'custom') return clamp(custom, 0.1, 10, 16 / 9);
  return parseAspectRatio(preset);
}
