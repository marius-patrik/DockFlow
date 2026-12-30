import type { ScratchpadEntry } from './scratchpad';
import type { WindowRect } from './window-types';

/**
 * Send a panel to the scratchpad (hidden). Re-sending an existing
 * entry moves it to the end (most-recent last) and updates geometry.
 */
export function sendToScratchpad(
  entries: ScratchpadEntry[],
  panelId: string,
  rect: WindowRect | null,
): ScratchpadEntry[] {
  return [...entries.filter((entry) => entry.panelId !== panelId), { panelId, rect, shown: false }];
}
