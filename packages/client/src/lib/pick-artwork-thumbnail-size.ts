import { ARTWORK_THUMBNAIL_SIZES, type ArtworkThumbnailSize } from './music-performance';

/** Smallest thumbnail size covering the rendered pixels (capped). */
export function pickArtworkThumbnailSize(
  cssPx: number,
  devicePixelRatio = 1,
): ArtworkThumbnailSize {
  const needed = Math.max(1, (Number.isFinite(cssPx) ? cssPx : 64) * (devicePixelRatio || 1));
  for (const size of ARTWORK_THUMBNAIL_SIZES) {
    if (size >= needed) return size;
  }
  return 512;
}
