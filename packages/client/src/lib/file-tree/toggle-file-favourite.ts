/** Toggle one path in the favourites list; returns the next list. */
export function toggleFileFavourite(favourites: readonly string[], path: string): string[] {
  return favourites.includes(path)
    ? favourites.filter((item) => item !== path)
    : [...favourites, path];
}
