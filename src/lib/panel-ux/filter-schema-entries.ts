/**
 * Schema-browser search: every query token must match the entry name or
 * type, case/diacritics-insensitively, with `_`/`-`/space equivalent so
 * "user accounts" finds `user_accounts` and "view" lists only views.
 */
export function filterSchemaEntries<T extends { name: string; type: string }>(
  entries: readonly T[],
  query: string,
): T[] {
  const fold = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[_-]+/g, ' ');
  const tokens = fold(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [...entries];
  return entries.filter((entry) => {
    const haystack = `${fold(entry.name)} ${fold(entry.type)}`;
    return tokens.every((token) => haystack.includes(token));
  });
}
