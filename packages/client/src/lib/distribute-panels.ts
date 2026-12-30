/**
 * Split panel ids across `slotCount` slots as contiguous chunks in
 * order; earlier slots take the remainder one each. Fewer panels than
 * slots leaves trailing slots empty (an empty editor group, like
 * VS Code); zero panels yields all-empty slots.
 */
export function distributePanels(panelIds: string[], slotCount: number): string[][] {
  const slots: string[][] = Array.from({ length: Math.max(1, slotCount) }, () => []);
  if (panelIds.length === 0) return slots;
  const base = Math.floor(panelIds.length / slots.length);
  const extra = panelIds.length % slots.length;
  let cursor = 0;
  for (let index = 0; index < slots.length; index++) {
    const size = base + (index < extra ? 1 : 0);
    slots[index] = panelIds.slice(cursor, cursor + size);
    cursor += size;
  }
  return slots;
}
