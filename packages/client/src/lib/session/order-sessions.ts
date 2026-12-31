/** A session row as far as list ordering cares. */
export interface OrderableSession {
  id: string;
  createdAt: string | Date;
}

function createdAtMs(row: OrderableSession): number {
  const ms = new Date(row.createdAt).getTime();
  return Number.isNaN(ms) ? Number.NEGATIVE_INFINITY : ms;
}

/**
 * Order for the devices/sessions list (UX §17): the current session
 * first so "This device" is never buried, then newest sign-in first.
 * Undatable rows sink last instead of jumping the queue, and equal
 * instants tie-break by id so the list never reshuffles between loads.
 * Pure; the input array is left untouched.
 */
export function orderSessions<T extends OrderableSession>(
  rows: readonly T[],
  currentId: string | null | undefined,
): T[] {
  return [...rows].sort((a, b) => {
    const aCurrent = currentId != null && a.id === currentId;
    const bCurrent = currentId != null && b.id === currentId;
    if (aCurrent !== bCurrent) return aCurrent ? -1 : 1;
    const aMs = createdAtMs(a);
    const bMs = createdAtMs(b);
    if (aMs !== bMs) return bMs - aMs;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}
