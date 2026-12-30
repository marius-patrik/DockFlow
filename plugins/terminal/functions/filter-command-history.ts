/** History entries matching every whitespace-separated query token
 * (case-insensitive substring), newest first. */
export function filterCommandHistory(history: string[], query: string): string[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return history;
  return history.filter((entry) => {
    const haystack = entry.toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}
