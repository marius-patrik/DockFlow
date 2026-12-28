import type { VirtualWindow } from './virtual-window';

/**
 * Grow a virtual window so a pinned index (the row being edited, the
 * focused cell) stays mounted even when scrolling would window it
 * out — unmounting the editor mid-edit would lose the draft and the
 * focus. Spacer geometry is recomputed from the grown bounds.
 */
export function expandVirtualWindow(
  win: VirtualWindow,
  pinnedIndex: number | null,
  rowHeight: number,
  count: number,
): VirtualWindow {
  if (pinnedIndex === null || pinnedIndex < 0 || pinnedIndex >= count) return win;
  const start = Math.min(win.start, pinnedIndex);
  const end = Math.max(win.end, pinnedIndex + 1);
  if (start === win.start && end === win.end) return win;
  return { start, end, offsetTop: start * rowHeight, totalHeight: win.totalHeight };
}
