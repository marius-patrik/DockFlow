/** Normalise a playlist-item metadata edit (title/rating/tags). */
export function normalizeItemMetadataPatch(input: {
  title?: string | undefined;
  rating?: number | undefined;
  artist?: string | undefined;
  album?: string | undefined;
  track?: number | null | undefined;
}): {
  title?: string;
  rating?: number;
  artist?: string;
  album?: string;
  track?: number | null;
} {
  const patch: ReturnType<typeof normalizeItemMetadataPatch> = {};
  if (input.title !== undefined) {
    const title = input.title.trim().slice(0, 512);
    if (!title) throw new Error('Title must not be empty');
    patch.title = title;
  }
  if (input.rating !== undefined)
    patch.rating = Math.max(0, Math.min(5, Math.round(input.rating) || 0));
  if (input.artist !== undefined) patch.artist = input.artist.trim().slice(0, 256);
  if (input.album !== undefined) patch.album = input.album.trim().slice(0, 256);
  if (input.track !== undefined)
    patch.track =
      input.track === null ? null : Math.max(1, Math.min(9999, Math.round(input.track) || 1));
  return patch;
}
