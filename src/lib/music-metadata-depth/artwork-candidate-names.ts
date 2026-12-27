/** Folder artwork filename priority (stem, any image extension). */
export const FOLDER_ARTWORK_STEMS = [
  'cover',
  'folder',
  'front',
  'album',
  'albumart',
  'album-art',
  'artwork',
  'thumb',
] as const;

/** Artist image filename priority beside the audio files. */
export const ARTIST_IMAGE_STEMS = [
  'artist',
  'artist-image',
  'artist_image',
  'band',
  'logo',
] as const;

export const ARTWORK_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.gif'] as const;

/** Pick the best artwork filename from a directory listing. */
export function pickArtworkFilename(filenames: string[], stems: readonly string[]): string | null {
  const byStem = new Map<string, string>();
  for (const filename of filenames) {
    const lower = filename.toLowerCase();
    const extension = ARTWORK_EXTENSIONS.find((ext) => lower.endsWith(ext));
    if (!extension) continue;
    const stem = lower.slice(0, -extension.length);
    if (!byStem.has(stem)) byStem.set(stem, filename);
  }
  for (const stem of stems) {
    const found = byStem.get(stem);
    if (found) return found;
  }
  return null;
}
