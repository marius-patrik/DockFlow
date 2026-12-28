/**
 * Rail overflow menu partition (general.railOverflow = menu): split
 * pinned ids into the ones that fit the measured rail axis and the
 * tail that moves behind the overflow button. One slot is reserved
 * for that button only when something actually overflows; the active
 * panel always stays visible, swapping with the last visible slot.
 */
export interface RailOverflowPartition<T extends string> {
  visible: T[];
  overflow: T[];
}

function safeExtent(value: number, fallback: number): number {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export function partitionRailOverflow<T extends string>(input: {
  ids: readonly T[];
  activeId: string | null | undefined;
  /** Measured rail-axis length available to pinned buttons + overflow. */
  available: number;
  /** One button's extent along the rail axis, px. */
  itemExtent: number;
  gap: number;
  /** Extent already taken on the axis (account/settings/recents). */
  reserved?: number;
}): RailOverflowPartition<T> {
  const { ids, activeId } = input;
  if (ids.length === 0) return { visible: [], overflow: [] };
  const item = safeExtent(input.itemExtent, 40);
  const gap = Number.isFinite(input.gap) && input.gap >= 0 ? input.gap : 0;
  const reserved =
    Number.isFinite(input.reserved) && (input.reserved ?? 0) > 0 ? (input.reserved ?? 0) : 0;
  const available = Number.isFinite(input.available) ? input.available - reserved : 0;
  const fits = (count: number) => count * item + Math.max(0, count - 1) * gap <= available;
  if (fits(ids.length)) return { visible: [...ids], overflow: [] };
  // Reserve one slot (plus its gap) for the overflow button itself.
  let visibleCount = 0;
  while (visibleCount < ids.length && fits(visibleCount + 2)) visibleCount += 1;
  const visible = ids.slice(0, visibleCount);
  const overflow = ids.slice(visibleCount);
  const activeIndex = activeId ? overflow.indexOf(activeId as T) : -1;
  if (activeIndex >= 0 && visible.length > 0) {
    const swapped = visible[visible.length - 1] as T;
    visible[visible.length - 1] = overflow[activeIndex] as T;
    overflow[activeIndex] = swapped;
  }
  return { visible, overflow };
}
