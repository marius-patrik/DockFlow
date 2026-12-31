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
