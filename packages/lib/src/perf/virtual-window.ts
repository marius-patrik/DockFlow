/**
 * Fixed-row-height virtual window (UX checklist §10, TODO row 45):
 * the one shared engine behind every virtualised long list (Music
 * tracks, Video playlist). Junk inputs clamp to a valid window;
 * `end` is exclusive and never exceeds `count`. Spacer geometry
 * (`offsetTop`/`totalHeight`) keeps the scrollbar and scroll anchor
 * stable while only the visible rows plus overscan mount.
 */
export interface VirtualWindow {
  start: number;
  end: number;
  offsetTop: number;
  totalHeight: number;
}

export function virtualWindow(input: {
  scrollTop: number;
  viewportHeight: number;
  rowHeight: number;
  count: number;
  overscan?: number;
}): VirtualWindow {
  const count = Math.max(0, Math.floor(input.count) || 0);
  const rowHeight = Math.max(1, input.rowHeight || 1);
  const viewportHeight = Math.max(0, input.viewportHeight || 0);
  const overscan = Math.max(0, Math.floor(input.overscan ?? 6) || 0);
  const totalHeight = count * rowHeight;
  const scrollTop = Math.min(Math.max(0, input.scrollTop || 0), Math.max(0, totalHeight));
  const firstVisible = Math.floor(scrollTop / rowHeight);
  const visibleCount = Math.ceil(viewportHeight / rowHeight) + 1;
  const start = Math.max(0, Math.min(count, firstVisible - overscan));
  const end = Math.max(start, Math.min(count, firstVisible + visibleCount + overscan));
  return { start, end, offsetTop: start * rowHeight, totalHeight };
}
