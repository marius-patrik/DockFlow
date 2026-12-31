import { describe, expect, test } from 'bun:test';
import { defaultVectorPreferences } from '@dockflow/plugin-vector/functions/illustrator/default-vector-preferences';
import {
  applyTouchGesture,
  touchGestureEnabled,
  touchWorkspaceMetrics,
  twoPointerGesture,
} from '../../../plugins/vector/functions/illustrator/touch-workspace';

const touchPrefs = () => {
  const prefs = defaultVectorPreferences();
  prefs.userInterface.touchWorkspace = true;
  return prefs;
};

describe('illustrator touch workspace preference', () => {
  test('stock metrics are the shipped rail when the preference is off', () => {
    expect(touchWorkspaceMetrics(defaultVectorPreferences())).toEqual({
      enabled: false,
      railWidthPx: 48,
      toolButtonWidthPx: 40,
      toolButtonMinHeightPx: 0,
      gapPx: 4,
    });
  });

  test('touch workspace widens the rail to >=44px hit targets', () => {
    const metrics = touchWorkspaceMetrics(touchPrefs());
    expect(metrics).toEqual({
      enabled: true,
      railWidthPx: 64,
      toolButtonWidthPx: 56,
      toolButtonMinHeightPx: 48,
      gapPx: 8,
    });
    expect(metrics.toolButtonWidthPx).toBeGreaterThanOrEqual(44);
    expect(metrics.toolButtonMinHeightPx).toBeGreaterThanOrEqual(44);
    // Button plus the rail padding (p-1 = 4px each side) fits the rail.
    expect(metrics.toolButtonWidthPx + 8).toBe(metrics.railWidthPx);
  });

  test('gestures engage only for touch pointers in the touch workspace', () => {
    expect(touchGestureEnabled(touchPrefs(), 'touch')).toBe(true);
    expect(touchGestureEnabled(touchPrefs(), 'mouse')).toBe(false);
    expect(touchGestureEnabled(touchPrefs(), 'pen')).toBe(false);
    expect(touchGestureEnabled(defaultVectorPreferences(), 'touch')).toBe(false);
  });

  test('two-pointer gesture reports pan, pinch scale and rotation', () => {
    const gesture = twoPointerGesture(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      [
        { x: 10, y: 20 },
        { x: 10, y: 220 },
      ],
    );
    expect(gesture.centre).toEqual({ x: 50, y: 0 });
    expect(gesture.panX).toBe(-40);
    expect(gesture.panY).toBe(120);
    expect(gesture.scaleFactor).toBe(2);
    expect(gesture.rotationDeg).toBeCloseTo(90);
  });

  test('coincident or junk pointers give a neutral gesture', () => {
    const gesture = twoPointerGesture(
      [
        { x: 10, y: 10 },
        { x: 10, y: 10 },
      ],
      [
        { x: Number.NaN, y: 0 },
        { x: 50, y: 0 },
      ],
    );
    expect(gesture.scaleFactor).toBe(1);
    expect(gesture.rotationDeg).toBe(0);
    expect(Number.isFinite(gesture.panX)).toBe(true);
    expect(Number.isFinite(gesture.panY)).toBe(true);
  });

  test('applying a gesture keeps the document point under the fingers', () => {
    const view = { scale: 1, offsetX: 0, offsetY: 0 };
    const gesture = twoPointerGesture(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      [
        { x: -40, y: 30 },
        { x: 160, y: 30 },
      ],
    );
    const next = applyTouchGesture(view, gesture);
    expect(next.scale).toBe(2);
    // Document point (50, 0) sat under the old midpoint (50, 0);
    // after pinch+pan it sits under the new midpoint (60, 30).
    expect(50 * next.scale + next.offsetX).toBe(60);
    expect(0 * next.scale + next.offsetY).toBe(30);
  });

  test('pinch zoom clamps through the view-system scale limits', () => {
    const view = { scale: 64, offsetX: 0, offsetY: 0 };
    const gesture = twoPointerGesture(
      [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
      ],
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
    );
    expect(applyTouchGesture(view, gesture).scale).toBe(64);
  });
});
