/** Toggle an id in a sticky list; returns the new list (deduped). */
export function toggleStickyPanel(sticky: string[], panelId: string): string[] {
  const unique = [...new Set(sticky)];
  return unique.includes(panelId) ? unique.filter((id) => id !== panelId) : [...unique, panelId];
}
