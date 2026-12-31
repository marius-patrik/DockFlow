/** Recently-used gallery presets, most recent first, capped. */
export function pushRecentShape(recent: string[], preset: string, cap = 8): string[] {
  return [preset, ...recent.filter((p) => p !== preset)].slice(0, cap);
}
