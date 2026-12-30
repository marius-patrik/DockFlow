import type { PictureCrop, PictureFormat } from './picture-format';
import { clamp } from './picture-format-clamp';

function sizeOrNull(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return Math.min(100, Math.max(0.1, Math.round(value * 100) / 100));
}

function normalizeCrop(input: Partial<PictureCrop> | null | undefined): PictureCrop {
  const crop: PictureCrop = {
    left: clamp(input?.left, 0, 90, 0),
    top: clamp(input?.top, 0, 90, 0),
    right: clamp(input?.right, 0, 90, 0),
    bottom: clamp(input?.bottom, 0, 90, 0),
  };
  // Opposite sides must leave at least 5% of the picture visible.
  for (const [a, b] of [
    ['left', 'right'],
    ['top', 'bottom'],
  ] as const) {
    const total = crop[a] + crop[b];
    if (total > 95) {
      crop[a] = (crop[a] / total) * 95;
      crop[b] = (crop[b] / total) * 95;
    }
  }
  return crop;
}

/** Trust boundary: junk repairs to stock picture formatting. */
export function normalizePictureFormat(input: unknown): PictureFormat {
  const raw = (input && typeof input === 'object' ? input : {}) as Partial<PictureFormat>;
  const borderColor =
    typeof raw.borderColor === 'string' && /^#[0-9a-f]{6}$/i.test(raw.borderColor)
      ? raw.borderColor.toLowerCase()
      : null;
  return {
    widthCm: sizeOrNull(raw.widthCm),
    heightCm: sizeOrNull(raw.heightCm),
    lockAspect: raw.lockAspect !== false,
    crop: normalizeCrop(raw.crop),
    brightness: clamp(raw.brightness, -100, 100, 0),
    contrast: clamp(raw.contrast, -100, 100, 0),
    saturation: clamp(raw.saturation, -100, 100, 0),
    borderColor,
    borderWidthPt: clamp(raw.borderWidthPt, 0, 12, 0),
    altText: typeof raw.altText === 'string' ? raw.altText.slice(0, 500) : '',
    decorative: raw.decorative === true,
  };
}
