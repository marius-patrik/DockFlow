/** Recent fonts/colours list maintenance (most recent first, deduped). */
export function pushRecent(list: string[], value: string, cap = 8): string[] {
  return [value, ...list.filter((v) => v !== value)].slice(0, cap);
}
