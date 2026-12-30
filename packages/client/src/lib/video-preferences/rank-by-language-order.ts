/** Rank track languages by the preference order; unlisted keep order. */
export function rankByLanguageOrder<T extends { language: string | null }>(
  tracks: T[],
  order: string[],
): T[] {
  const rank = (track: T) => {
    const index = track.language ? order.indexOf(track.language.toLowerCase()) : -1;
    return index === -1 ? order.length : index;
  };
  return [...tracks].sort((a, b) => rank(a) - rank(b));
}
