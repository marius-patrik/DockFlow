/**
 * Floating-window stacking order (slice 11): proper-desktop z-order
 * as data instead of an ever-growing counter. The order lists window
 * keys bottom -> top and persists in the windows meta, so stacking
 * survives reloads and workspace switches.
 *
 * - raise/lower swap with the neighbouring window; bring-to-front /
 *   send-to-back move to the ends. Edge moves are honest no-ops.
 * - Always-on-top windows form a band above every normal window,
 *   ordered among themselves by the same list.
 * - Unknown/new windows join on top (they just opened); stale keys
 *   for closed windows are pruned on normalisation.
 * Pure functions; layout.ts owns DOM z-index application.
 */

export type StackingOp = 'raise' | 'lower' | 'front' | 'back';

/** First z-index inside the floating overlay host's stacking context. */
export const STACKING_BASE_Z = 41;
export const MAX_STACKING_ORDER = 200;

/** Parse persisted stacking order defensively; junk recovers empty. */
export function parseStackingOrder(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(value.filter((id): id is string => typeof id === 'string' && id.length > 0)),
  ].slice(-MAX_STACKING_ORDER);
}

/**
 * Reconcile the persisted order with the windows that exist now:
 * known keys keep their relative order, missing windows append on
 * top in the order given, stale keys drop.
 */
export function normalizeStackingOrder(order: string[], windowKeys: string[]): string[] {
  const present = new Set(windowKeys);
  const kept = parseStackingOrder(order).filter((key) => present.has(key));
  const known = new Set(kept);
  for (const key of windowKeys) {
    if (!known.has(key)) kept.push(key);
  }
  return kept.slice(-MAX_STACKING_ORDER);
}

/** Apply one stacking operation; returns a new order (input untouched). */
export function applyStackingOp(order: string[], key: string, op: StackingOp): string[] {
  const next = parseStackingOrder(order);
  const index = next.indexOf(key);
  if (index === -1) {
    // A window the order has never seen: raising puts it on top,
    // lowering puts it at the bottom.
    return op === 'raise' || op === 'front' ? [...next, key] : [key, ...next];
  }
  next.splice(index, 1);
  switch (op) {
    case 'front':
      next.push(key);
      break;
    case 'back':
      next.unshift(key);
      break;
    case 'raise':
      next.splice(Math.min(index + 1, next.length), 0, key);
      break;
    case 'lower':
      next.splice(Math.max(index - 1, 0), 0, key);
      break;
  }
  return next;
}

/**
 * Z-index for one window: normal windows stack from the base in
 * order; always-on-top windows stack above all normal windows,
 * keeping their relative order. Unknown keys sit at the base.
 */
export function stackingZIndex(
  order: string[],
  key: string,
  alwaysOnTopKeys: ReadonlySet<string>,
): number {
  const normalized = parseStackingOrder(order);
  const index = normalized.indexOf(key);
  if (index === -1) return STACKING_BASE_Z;
  if (!alwaysOnTopKeys.has(key)) {
    const below = normalized.slice(0, index).filter((entry) => !alwaysOnTopKeys.has(entry));
    return STACKING_BASE_Z + below.length;
  }
  const normalCount = normalized.filter((entry) => !alwaysOnTopKeys.has(entry)).length;
  const belowOnTop = normalized
    .slice(0, index)
    .filter((entry) => alwaysOnTopKeys.has(entry)).length;
  return STACKING_BASE_Z + normalCount + belowOnTop;
}

/** Position readout for the overview: 1 = bottom, count = top. */
export function stackingPosition(
  order: string[],
  key: string,
): { position: number; count: number } | null {
  const normalized = parseStackingOrder(order);
  const index = normalized.indexOf(key);
  if (index === -1) return null;
  return { position: index + 1, count: normalized.length };
}
