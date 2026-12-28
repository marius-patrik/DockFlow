/** Case/diacritics-insensitive tab filter for the overflow menu search. */
export function filterTabsByQuery<T extends { title: string; id: string }>(
  tabs: readonly T[],
  query: string,
): T[] {
  const fold = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const needle = fold(query.trim());
  if (!needle) return [...tabs];
  return tabs.filter((tab) => fold(tab.title).includes(needle) || fold(tab.id).includes(needle));
}
