import type { Vec } from './model';
import {
  panView,
  type ViewState,
  zoomAtPoint,
} from './view-system';
import type { VectorPreferences } from './workspace';
/**
 * Touch workspace (parity §23, User Interface preference
 * `touchWorkspace`). Stock behaviour is the default: with the
 * preference off the metrics are exactly the shipped tools rail
 * (48px rail, 40px buttons, 4px gap, no minimum button height).
 * With it on, the rail widens and every tool button becomes a
 * >=44px hit target. The two-pointer gesture math (pinch zoom,
 * two-finger pan, rotation readout) is pure and composes the
 * existing view-system zoom/pan so scale clamping stays single-
 * sourced there; binding it to canvas pointer events is the
 * named follow-up, the rail hit targets are wired now.
 */

export interface TouchWorkspaceMetrics {
  enabled: boolean;
  railWidthPx: number;
  toolButtonWidthPx: number;
  /** 0 = no minimum beyond the stock button height. */
  toolButtonMinHeightPx: number;
  gapPx: number;
}

export function touchWorkspaceMetrics(prefs: VectorPreferences): TouchWorkspaceMetrics {
  if (!prefs.userInterface.touchWorkspace) {
    return {
      enabled: false,
      railWidthPx: 48,
      toolButtonWidthPx: 40,
      toolButtonMinHeightPx: 0,
      gapPx: 4,
    };
  }
  return {
    enabled: true,
    railWidthPx: 64,
    toolButtonWidthPx: 56,
    toolButtonMinHeightPx: 48,
    gapPx: 8,
  };
}

/** Touch gestures only engage in the touch workspace, never for mouse. */
export function touchGestureEnabled(prefs: VectorPreferences, pointerType: string): boolean {
  return prefs.userInterface.touchWorkspace && pointerType === 'touch';
}

export interface TwoPointerGesture {
  /** Midpoint of the two pointers before the move (screen px). */
  centre: Vec;
  /** Midpoint movement (screen px): the two-finger pan. */
  panX: number;
  panY: number;
  /** Pinch distance ratio; 1 when either pair is coincident/junk. */
  scaleFactor: number;
  /** Signed rotation of the pointer pair, degrees in (-180, 180]. */
  rotationDeg: number;
}

const finitePoint = (point: Vec): Vec => ({
  x: Number.isFinite(point.x) ? point.x : 0,
  y: Number.isFinite(point.y) ? point.y : 0,
});

const midpoint = (a: Vec, b: Vec): Vec => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Gesture delta between two consecutive two-pointer samples. */
export function twoPointerGesture(
  previous: readonly [Vec, Vec],
  next: readonly [Vec, Vec],
): TwoPointerGesture {
  const [prevA, prevB] = [finitePoint(previous[0]), finitePoint(previous[1])];
  const [nextA, nextB] = [finitePoint(next[0]), finitePoint(next[1])];
  const centre = midpoint(prevA, prevB);
  const nextCentre = midpoint(nextA, nextB);
  const prevDx = prevB.x - prevA.x;
  const prevDy = prevB.y - prevA.y;
  const nextDx = nextB.x - nextA.x;
  const nextDy = nextB.y - nextA.y;
  const prevDistance = Math.hypot(prevDx, prevDy);
  const nextDistance = Math.hypot(nextDx, nextDy);
  const usable = prevDistance > 0 && nextDistance > 0;
  let rotationDeg = 0;
  if (usable) {
    rotationDeg = ((Math.atan2(nextDy, nextDx) - Math.atan2(prevDy, prevDx)) * 180) / Math.PI;
    if (rotationDeg <= -180) rotationDeg += 360;
    if (rotationDeg > 180) rotationDeg -= 360;
  }
  return {
    centre,
    panX: nextCentre.x - centre.x,
    panY: nextCentre.y - centre.y,
    scaleFactor: usable ? nextDistance / prevDistance : 1,
    rotationDeg,
  };
}

/**
 * Apply a pinch/pan gesture to the view: zoom about the previous
 * midpoint, then pan by the midpoint movement, so the document
 * point under the fingers tracks them. Rotation is reported by
 * the gesture but the view model has no rotation, so it is not
 * applied here.
 */
export function applyTouchGesture(view: ViewState, gesture: TwoPointerGesture): ViewState {
  return panView(
    zoomAtPoint(view, gesture.centre, gesture.scaleFactor),
    gesture.panX,
    gesture.panY,
  );
}
