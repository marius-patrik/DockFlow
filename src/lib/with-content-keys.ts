/**
 * Pair each item with a React key derived from its content, for static
 * or positional lists whose items have no stable id (token streams,
 * table cells, chart slices, transcript blocks). Distinct content
 * keeps its identity across reorders; exact duplicates get an
 * occurrence suffix, so they stay positional among themselves — the
 * best identity available without inventing ids. Editable rows whose
 * content changes while focused must use real stable ids instead:
 * a content key would remount the input mid-edit.
 */
export function withContentKeys<T>(
  items: readonly T[],
  contentKey: (item: T) => string,
): { key: string; item: T }[] {
  const occurrences = new Map<string, number>();
  return items.map((item) => {
    const base = contentKey(item);
    const seen = occurrences.get(base) ?? 0;
    occurrences.set(base, seen + 1);
    return { key: seen === 0 ? base : `${base}#${seen}`, item };
  });
}
