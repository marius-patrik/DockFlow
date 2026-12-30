/** Derive a saved-query name from its first meaningful line. */
export function savedQueryName(sql: string): string {
  const line = sql
    .split('\n')
    .map((part) => part.trim())
    .find((part) => part.length > 0 && !part.startsWith('--'));
  const name = (line ?? 'Query').replace(/\s+/g, ' ').replace(/;$/, '');
  return name.length > 48 ? `${name.slice(0, 47)}…` : name;
}
