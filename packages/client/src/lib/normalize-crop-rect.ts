import type { CropRect } from './video-display';
import { clamp } from './video-display-clamp';

export function normalizeCropRect(rect: CropRect | null | undefined): CropRect | null {
  if (!rect) return null;
  const width = clamp(rect.width, 0.05, 1, 1);
  const height = clamp(rect.height, 0.05, 1, 1);
  if (width >= 0.999 && height >= 0.999) return null;
  return {
    x: clamp(rect.x, 0, 1 - width, 0),
    y: clamp(rect.y, 0, 1 - height, 0),
    width,
    height,
  };
}
