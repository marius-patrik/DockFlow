/** Parse a comma list spec: `a,b,-c` → ordered visible + hidden sets.
 * Unknown/duplicate ids drop; ids absent from the spec append visible
 * in catalogue order (so new controls appear without a migration). */
export function parseIdList<T extends string>(
  spec: unknown,
  catalogue: readonly T[],
): { visible: T[]; hidden: T[] } {
  const visible: T[] = [];
  const hidden: T[] = [];
  const seen = new Set<string>();
  if (typeof spec === 'string') {
    for (const raw of spec.split(',')) {
      const token = raw.trim();
      if (!token) continue;
      const hide = token.startsWith('-');
      const id = (hide ? token.slice(1) : token).split(':')[0]?.trim() ?? '';
      if (!catalogue.includes(id as T) || seen.has(id)) continue;
      seen.add(id);
      (hide ? hidden : visible).push(id as T);
    }
  }
  for (const id of catalogue) if (!seen.has(id)) visible.push(id);
  return { visible, hidden };
}
