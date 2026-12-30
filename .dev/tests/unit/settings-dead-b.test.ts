import { describe, expect, test } from 'bun:test';
import {
  imageWheelZooms,
  resolveImageCanvasColour,
} from '@dockflow/plugin-image/functions/image-workspace';
import {
  loadVectorPreferences,
  nudgeDistance,
  vectorCanvasColor,
  vectorCanvasCursor,
} from '@dockflow/plugin-vector/functions/illustrator/preferences';
import { defaultVectorPreferences } from '@dockflow/plugin-vector/functions/illustrator/workspace';
import {
  defaultPreferences as blenderDefaults,
  blenderResolutionScale,
  blenderShowGizmos,
} from '../../../packages/client/src/lib/blender/workspaces';
import { cadRecoveryIntervalMs } from '../../../packages/client/src/lib/cad/cad-recovery-interval-ms';
import { DEFAULT_CAD_PREFERENCES } from '../../../packages/client/src/lib/cad/customisation';
import { snapSketchPoint } from '../../../packages/client/src/lib/cad/snap-sketch-point';
import { defaultVectorPreferences } from '../../../packages/client/src/lib/illustrator/default-vector-preferences';
import { loadVectorPreferences } from '../../../packages/client/src/lib/illustrator/load-vector-preferences';
import { nudgeDistance } from '../../../packages/client/src/lib/illustrator/nudge-distance';
import { vectorCanvasColor } from '../../../packages/client/src/lib/illustrator/vector-canvas-color';
import { vectorCanvasCursor } from '../../../packages/client/src/lib/illustrator/vector-canvas-cursor';
import {
  imageWheelZooms,
  resolveImageCanvasColour,
} from '../../../packages/client/src/lib/image-workspace';
import {
  DEFAULT_PCB_PREFERENCES,
  nearestPinSnap,
  pcbTouchTargetMinHeightPx,
  resolvePcbReducedMotion,
} from '../../../packages/client/src/lib/kicad/customisation';

describe('settings dead keys group B wiring', () => {
  test('cad sketchSnapping/snapIncrementMm/angleSnapDeg', () => {
    const prefs = { ...DEFAULT_CAD_PREFERENCES };
    expect(snapSketchPoint(prefs, [1.4, 2.6])).toEqual([1, 3]); // stock 1mm
    expect(snapSketchPoint({ ...prefs, sketchSnapping: false }, [1.4, 2.6])).toEqual([1.4, 2.6]);
    expect(snapSketchPoint({ ...prefs, snapIncrementMm: 5 }, [7, 12])).toEqual([5, 10]);
    // near-horizontal segment snaps to 0° grid, far angle untouched
    const near = snapSketchPoint(prefs, [10, 0.2], [0, 0]);
    expect(near[1]).toBe(0);
    const far = snapSketchPoint(prefs, [10, 3], [0, 0]);
    expect(far).toEqual([10, 3]);
  });

  test('cad autosaveIntervalSec recovery interval', () => {
    expect(cadRecoveryIntervalMs(DEFAULT_CAD_PREFERENCES)).toBe(300_000);
    expect(
      cadRecoveryIntervalMs({ ...DEFAULT_CAD_PREFERENCES, autosaveIntervalSec: 0 }),
    ).toBeNull();
    expect(cadRecoveryIntervalMs({ ...DEFAULT_CAD_PREFERENCES, autosaveIntervalSec: 60 })).toBe(
      60_000,
    );
  });

  test('pcb snapToPins nearest pin, reducedMotion, touchTargetScale', () => {
    const pins = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ];
    expect(nearestPinSnap({ x: 9.4, y: 0.2 }, pins, 1.27)).toEqual({ x: 10, y: 0 });
    expect(nearestPinSnap({ x: 5, y: 5 }, pins, 1.27)).toBeNull();
    expect(nearestPinSnap({ x: 0, y: 0 }, pins, 0)).toBeNull();
    expect(resolvePcbReducedMotion(DEFAULT_PCB_PREFERENCES, true)).toBe(true);
    expect(
      resolvePcbReducedMotion({ ...DEFAULT_PCB_PREFERENCES, reducedMotion: 'full' }, true),
    ).toBe(false);
    expect(
      resolvePcbReducedMotion({ ...DEFAULT_PCB_PREFERENCES, reducedMotion: 'reduce' }, false),
    ).toBe(true);
    expect(pcbTouchTargetMinHeightPx(DEFAULT_PCB_PREFERENCES)).toBe(28);
    expect(pcbTouchTargetMinHeightPx({ ...DEFAULT_PCB_PREFERENCES, touchTargetScale: 2 })).toBe(56);
    expect(pcbTouchTargetMinHeightPx({ ...DEFAULT_PCB_PREFERENCES, touchTargetScale: 99 })).toBe(
      70,
    );
  });

  test('vector keyboardIncrement/canvasColor/preciseCursors', () => {
    const prefs = defaultVectorPreferences();
    expect(nudgeDistance(prefs, false)).toBe(1);
    expect(nudgeDistance(prefs, true)).toBe(10);
    prefs.general.keyboardIncrement = 2.5;
    expect(nudgeDistance(prefs, false)).toBe(2.5);
    expect(vectorCanvasColor(prefs)).toBe('#2b2b2e');
    prefs.userInterface.canvasColor = 'junk';
    expect(vectorCanvasColor(prefs)).toBe('#2b2b2e');
    expect(vectorCanvasCursor(prefs, undefined)).toBeUndefined();
    prefs.general.preciseCursors = true;
    expect(vectorCanvasCursor(prefs, undefined)).toBe('crosshair');
    expect(loadVectorPreferences().general.keyboardIncrement).toBe(1);
  });

  test('image canvasColour/zoomWithScrollWheel', () => {
    expect(resolveImageCanvasColour(undefined)).toBe('#282828');
    expect(resolveImageCanvasColour({ interface: { canvasColour: '#112233' } })).toBe('#112233');
    expect(resolveImageCanvasColour({ interface: { canvasColour: 'red' } })).toBe('#282828');
    expect(imageWheelZooms(undefined, { ctrlKey: false, metaKey: false })).toBe(false);
    expect(imageWheelZooms(undefined, { ctrlKey: true, metaKey: false })).toBe(true);
    expect(
      imageWheelZooms({ tools: { zoomWithScrollWheel: true } }, { ctrlKey: false, metaKey: false }),
    ).toBe(true);
  });

  test('blender resolutionScale/showGizmos', () => {
    const prefs = blenderDefaults();
    expect(blenderResolutionScale(prefs)).toBe(1);
    expect(blenderResolutionScale({ ...prefs, resolutionScale: 0.5 })).toBe(0.5);
    expect(blenderResolutionScale({ ...prefs, resolutionScale: 99 })).toBe(4);
    expect(blenderShowGizmos(prefs)).toBe(true);
    expect(
      blenderShowGizmos({ ...prefs, viewport: { ...prefs.viewport, showGizmos: false } }),
    ).toBe(false);
  });
});
