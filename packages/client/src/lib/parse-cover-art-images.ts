import type { BookletImage } from './music-enrichment';

export function parseCoverArtImages(json: unknown): BookletImage[] {
  const images = (json as { images?: Record<string, unknown>[] } | null)?.images ?? [];
  return images
    .filter((image) => typeof image.image === 'string')
    .map((image) => {
      const types = Array.isArray(image.types)
        ? (image.types as unknown[]).filter((entry): entry is string => typeof entry === 'string')
        : [];
      const thumbnails = (image.thumbnails ?? {}) as Record<string, unknown>;
      return {
        id: String(image.id ?? ''),
        types,
        comment: typeof image.comment === 'string' ? image.comment : '',
        imageUrl: image.image as string,
        thumbnailUrl:
          typeof thumbnails['250'] === 'string'
            ? thumbnails['250']
            : typeof thumbnails.small === 'string'
              ? thumbnails.small
              : (image.image as string),
        isBooklet: types.some((type) => /booklet|liner|tray|medium/i.test(type)),
      };
    });
}
