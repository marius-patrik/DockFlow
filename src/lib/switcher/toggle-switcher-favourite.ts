/** Toggle one panel id in the switcher favourites list, deduped. */
export function toggleSwitcherFavourite(favourites: readonly string[], id: string): string[] {
  return favourites.includes(id) ? favourites.filter((entry) => entry !== id) : [...favourites, id];
}
