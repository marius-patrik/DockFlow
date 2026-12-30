import sharp from 'sharp';
import type { DerivativeProducer } from './media-derivative-handler';

/**
 * Image thumbnail derivative (database.md §9): recipe v1 is a
 * 512px-inside WebP at quality 80, EXIF orientation applied, never
 * enlarged. The producer owns recipe semantics — an unknown
 * recipe version throws (dead-letters visibly) instead of silently
 * producing v1 bytes under a v2 label, because the recipe version
 * is part of the derivative's identity. Non-image source bytes
 * throw from sharp the same way.
 */
export const imageThumbnailProducer: DerivativeProducer = {
  derivativeKind: 'thumbnail',
  produce: async ({ sourceBytes, recipeVersion }) => {
    if (recipeVersion !== 1) {
      throw new Error(`thumbnail recipe v${recipeVersion} is not implemented (only v1)`);
    }
    const { data, info } = await sharp(Buffer.from(sourceBytes))
      .rotate()
      .resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    return {
      bytes: new Uint8Array(data),
      contentType: 'image/webp',
      metadata: { width: info.width, height: info.height, format: 'webp' },
    };
  },
};
