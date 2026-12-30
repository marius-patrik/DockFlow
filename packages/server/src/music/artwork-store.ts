export interface StoredArtwork {
  object: string;
  path: string;
  format: string;
  width: number | null;
  height: number | null;
  sizeBytes: number;
}

export const EXTENSION_BY_FORMAT: Record<string, string> = {
  jpeg: 'jpg',
  png: 'png',
  webp: 'webp',
  gif: 'gif',
  avif: 'avif',
};

export const MAX_ARTWORK_BYTES = 16 * 1024 * 1024;
