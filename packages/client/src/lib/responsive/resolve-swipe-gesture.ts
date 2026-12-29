/**
 * Edge-swipe classification (UX checklist §11, touch): a horizontal
 * touch swipe that starts at the sidebar's window edge and travels
 * inward opens the sidebar overlay; a swipe back toward that edge
 * closes it. Vertical-dominant movement is scrolling and never
 * classifies, so panel content keeps its scroll gesture. Pure: the
 * caller feeds touch start/end points and the viewport width in.
 */

export interface SwipePoint {
  x: number;
  y: number;
}

export interface SwipeGestureInput {
  start: SwipePoint;
  end: SwipePoint;
  viewportWidthPx: number;
  /** Which window edge the sidebar lives on. */
  sidebarSide: 'left' | 'right';
  /** Sidebar overlay currently open (close gesture armed). */
  sidebarOpen: boolean;
  /** Edge band (px) an opening swipe must start inside. */
  edgeBandPx?: number;
  /** Minimum horizontal travel (px) that counts as a swipe. */
  minTravelPx?: number;
}

export type SwipeGesture = 'open-sidebar' | 'close-sidebar' | null;

export function resolveSwipeGesture(input: SwipeGestureInput): SwipeGesture {
  const edgeBand = input.edgeBandPx ?? 24;
  const minTravel = input.minTravelPx ?? 56;
  const dx = input.end.x - input.start.x;
  const dy = input.end.y - input.start.y;
  if (Math.abs(dx) < minTravel || Math.abs(dx) < Math.abs(dy) * 1.5) return null;
  const inward = input.sidebarSide === 'left' ? dx > 0 : dx < 0;
  const startsAtEdge =
    input.sidebarSide === 'left'
      ? input.start.x <= edgeBand
      : input.start.x >= input.viewportWidthPx - edgeBand;
  if (inward && startsAtEdge && !input.sidebarOpen) return 'open-sidebar';
  if (!inward && input.sidebarOpen) return 'close-sidebar';
  return null;
}
