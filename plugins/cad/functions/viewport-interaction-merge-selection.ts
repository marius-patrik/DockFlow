export function mergeSelection(
  current: string[],
  hit: string[],
  mode: 'replace' | 'add' | 'remove',
): string[] {
  if (mode === 'replace') return [...new Set(hit)];
  if (mode === 'add') return [...new Set([...current, ...hit])];
  const remove = new Set(hit);
  return current.filter((id) => !remove.has(id));
}
