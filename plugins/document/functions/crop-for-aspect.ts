import type { PictureCrop } from './picture-format';

/** Centred crop percentages that yield `ratio` from the natural size. */
export function cropForAspect(
  naturalWidth: number,
  naturalHeight: number,
  ratio: number | null,
): PictureCrop {
  const none: PictureCrop = { left: 0, top: 0, right: 0, bottom: 0 };
  if (!ratio || naturalWidth <= 0 || naturalHeight <= 0) return none;
  const natural = naturalWidth / naturalHeight;
  if (Math.abs(natural - ratio) < 0.001) return none;
  if (natural > ratio) {
    const side = ((1 - ratio / natural) / 2) * 100;
    return { ...none, left: side, right: side };
  }
  const side = ((1 - natural / ratio) / 2) * 100;
  return { ...none, top: side, bottom: side };
}
