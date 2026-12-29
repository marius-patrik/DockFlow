/**
 * Window-width breakpoints (UX checklist §11): one resolver every
 * chrome surface reads, so sidebar, omnibar, statusbar and empty-state
 * copy shed at the same widths instead of each inventing a threshold.
 * `compact` covers the 480 px design point and below; `narrow` is the
 * half-screen laptop window; `standard` a full laptop; `wide` external
 * displays. Pure: callers feed the measured width in.
 */

export type Breakpoint = 'compact' | 'narrow' | 'standard' | 'wide';

/** Minimum width (px) of each breakpoint, ascending. */
export const BREAKPOINT_MIN_WIDTH: Record<Breakpoint, number> = {
  compact: 0,
  narrow: 640,
  standard: 960,
  wide: 1280,
};

export function resolveBreakpoint(widthPx: number): Breakpoint {
  if (!Number.isFinite(widthPx) || widthPx < BREAKPOINT_MIN_WIDTH.narrow) return 'compact';
  if (widthPx < BREAKPOINT_MIN_WIDTH.standard) return 'narrow';
  if (widthPx < BREAKPOINT_MIN_WIDTH.wide) return 'standard';
  return 'wide';
}
