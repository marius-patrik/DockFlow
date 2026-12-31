import type { ScratchpadEntry } from './scratchpad';

/** Remove a panel from the scratchpad entirely (back to normal). */
export function removeFromScratchpad(
  entries: ScratchpadEntry[],
  panelId: string,
): ScratchpadEntry[] {
  return entries.filter((entry) => entry.panelId !== panelId);
}
