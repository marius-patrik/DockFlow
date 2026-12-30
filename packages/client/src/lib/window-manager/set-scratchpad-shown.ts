import type { ScratchpadEntry } from './scratchpad';
import type { WindowRect } from './window-types';

/** Mark one entry shown/hidden, preserving order. */
export function setScratchpadShown(
  entries: ScratchpadEntry[],
  panelId: string,
  shown: boolean,
  rect?: WindowRect | null,
): ScratchpadEntry[] {
  return entries.map((entry) =>
    entry.panelId === panelId
      ? { ...entry, shown, rect: rect === undefined ? entry.rect : rect }
      : entry,
  );
}
