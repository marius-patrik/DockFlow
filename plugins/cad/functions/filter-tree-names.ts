/** Browser-tree filter: diacritics-folded substring over names. */
export function filterTreeNames<T extends { name: string }>(items: T[], filter: string): T[] {
  const needle = filter
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (!needle) return items;
  return items.filter((item) =>
    item.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .includes(needle),
  );
}
