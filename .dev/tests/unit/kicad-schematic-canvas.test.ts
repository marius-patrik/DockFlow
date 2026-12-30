import { describe, expect, test } from 'bun:test';
import { coordinateReadout } from '../../../packages/client/src/lib/kicad/coordinate-readout';
import { cursorGeometry } from '../../../packages/client/src/lib/kicad/cursor-geometry';
import { normalizePcbPreferences } from '../../../packages/client/src/lib/kicad/customisation';
import { gridSpacingInUnit } from '../../../packages/client/src/lib/kicad/grid-spacing-in-unit';
import { gridStepMm } from '../../../packages/client/src/lib/kicad/grid-step-mm';
import { panView } from '../../../packages/client/src/lib/kicad/pan-view';
import { pinchView } from '../../../packages/client/src/lib/kicad/pinch-view';
import { rulerTicks } from '../../../packages/client/src/lib/kicad/ruler-ticks';
import { zoomAtPoint } from '../../../packages/client/src/lib/kicad/schematic-canvas-zoom-at-point';
import { screenToSheet } from '../../../packages/client/src/lib/kicad/screen-to-sheet';
import { sheetToScreen } from '../../../packages/client/src/lib/kicad/sheet-to-screen';
import { snapSheetPoint } from '../../../packages/client/src/lib/kicad/snap-sheet-point';
import { visibleGrid } from '../../../packages/client/src/lib/kicad/visible-grid';
import { wheelView } from '../../../packages/client/src/lib/kicad/wheel-view';
import { zoomPercent } from '../../../packages/client/src/lib/kicad/zoom-percent';

const view = { x: 40, y: 40, scale: 4 };
const viewport = { width: 800, height: 600 };

describe('kicad schematic canvas (slice 42)', () => {
  test('zoom to cursor keeps the anchored sheet point fixed', () => {
    const anchor = { x: 300, y: 200 };
    const before = screenToSheet(view, anchor);
    for (const factor of [1.25, 0.8, 10, 0.01]) {
      const zoomed = zoomAtPoint(view, anchor, factor);
      const after = screenToSheet(zoomed, anchor);
      expect(after.x).toBeCloseTo(before.x, 9);
      expect(after.y).toBeCloseTo(before.y, 9);
    }
    expect(zoomAtPoint(view, anchor, 1000).scale).toBe(40);
    expect(zoomAtPoint(view, anchor, 0.0001).scale).toBe(0.5);
    expect(zoomAtPoint(view, anchor, Number.NaN).scale).toBe(4);
    expect(sheetToScreen(view, screenToSheet(view, anchor))).toEqual(anchor);
    expect(zoomPercent({ x: 0, y: 0, scale: 96 / 25.4 })).toBeCloseTo(100, 9);
  });

  test('pan and pinch: midpoint travel pans, ratio zooms at midpoint', () => {
    expect(panView(view, 10, -5)).toEqual({ x: 50, y: 35, scale: 4 });
    const pinched = pinchView(view, { x: 400, y: 300 }, { x: 420, y: 310 }, 2);
    expect(pinched.scale).toBe(8);
    // Sheet point under the old midpoint lands under the new midpoint.
    const sheet = screenToSheet(view, { x: 400, y: 300 });
    const landed = sheetToScreen(pinched, sheet);
    expect(landed.x).toBeCloseTo(420, 9);
    expect(landed.y).toBeCloseTo(310, 9);
  });

  test('wheel: zoom-to-cursor, scroll-pan, ctrl pinch, delta modes', () => {
    const base = {
      deltaX: 0,
      deltaY: -100,
      deltaMode: 0,
      ctrlKey: false,
      metaKey: false,
      anchorPx: { x: 300, y: 200 },
      viewport,
    };
    const zoomed = wheelView(view, base, 'zoom');
    expect(zoomed.scale).toBeGreaterThan(4);
    expect(screenToSheet(zoomed, base.anchorPx).x).toBeCloseTo(
      screenToSheet(view, base.anchorPx).x,
      9,
    );
    expect(wheelView(view, { ...base, deltaY: 120, deltaX: 30 }, 'pan')).toEqual({
      x: 10,
      y: -80,
      scale: 4,
    });
    // Shift swaps scroll axes; ctrl always zooms even in pan mode.
    expect(wheelView(view, { ...base, deltaY: 50 }, 'pan', true).x).toBe(-10);
    expect(wheelView(view, { ...base, ctrlKey: true }, 'pan').scale).toBeGreaterThan(4);
    // Line-mode deltas normalise (3 lines ≈ 48 px).
    const lines = wheelView(view, { ...base, deltaY: 3, deltaMode: 1 }, 'pan');
    expect(lines.y).toBe(40 - 48);
  });

  test('grid: mil/mm spacing, viewport clipping, density doubling, majors', () => {
    expect(gridStepMm(50, 'mil')).toBeCloseTo(1.27, 9);
    expect(gridStepMm(1.27, 'mm')).toBeCloseTo(1.27, 9);
    expect(gridSpacingInUnit(1.27, 'mil')).toBeCloseTo(50, 9);
    expect(gridStepMm(-5, 'mm')).toBe(1.27);
    const grid = visibleGrid(view, viewport, 1.27);
    expect(grid.stepMm).toBe(1.27);
    expect(grid.xs.length).toBe(157);
    expect(
      grid.xs.every((line) => Math.abs(line.at / 1.27 - Math.round(line.at / 1.27)) < 1e-9),
    ).toBe(true);
    expect(grid.xs.find((line) => line.at === 0)?.major).toBe(true);
    // Zoomed far out the step doubles instead of flooding.
    const far = visibleGrid({ x: 0, y: 0, scale: 0.5 }, viewport, 0.1);
    expect(far.stepMm).toBeGreaterThan(0.1);
    expect(far.xs.length).toBeLessThanOrEqual(400);
    // Panned view clips to the visible sheet range.
    const panned = visibleGrid({ x: -4000, y: 40, scale: 4 }, viewport, 1.27);
    expect(panned.xs[0]!.at).toBeGreaterThan(900);
  });

  test('snap: placement/wire/drag point snaps, Alt override passes raw', () => {
    expect(snapSheetPoint({ x: 1.4, y: 2.6 }, 1.27, true)).toEqual({ x: 1.27, y: 2.54 });
    expect(snapSheetPoint({ x: 1.4, y: 2.6 }, 1.27, true, true)).toEqual({ x: 1.4, y: 2.6 });
    expect(snapSheetPoint({ x: 1.4, y: 2.6 }, 1.27, false)).toEqual({ x: 1.4, y: 2.6 });
  });

  test('cursor geometry per style', () => {
    const point = { x: 10, y: 10 };
    const small = cursorGeometry('crosshair', point, view, viewport);
    expect(small.segments).toHaveLength(4);
    expect(small.hideNative).toBe(true);
    const full = cursorGeometry('full-crosshair', point, view, viewport);
    expect(full.segments).toEqual([
      { x1: 0, y1: 80, x2: 800, y2: 80 },
      { x1: 80, y1: 0, x2: 80, y2: 600 },
    ]);
    expect(cursorGeometry('dot', point, view, viewport).dotRadius).toBe(3);
    expect(cursorGeometry('arrow', point, view, viewport)).toEqual({
      segments: [],
      dotRadius: 0,
      hideNative: false,
    });
  });

  test('rulers: nice steps, labels on majors, minors between', () => {
    const ticks = rulerTicks(view, viewport, 'x');
    const majors = ticks.filter((tick) => tick.major);
    expect(majors.length).toBe(10);
    expect(majors.every((tick) => tick.label !== '')).toBe(true);
    expect(ticks.filter((tick) => !tick.major).every((tick) => tick.label === '')).toBe(true);
    const step = majors[1]!.at - majors[0]!.at;
    expect([1, 2, 5, 10, 20, 50]).toContain(step);
    expect(majors[0]!.px).toBeCloseTo(view.x + majors[0]!.at * view.scale, 9);
  });

  test('readout: absolute + relative origin + distance', () => {
    const readout = coordinateReadout({ x: 13, y: 14 }, { x: 10, y: 10 });
    expect(readout.absolute).toEqual({ x: 13, y: 14 });
    expect(readout.relative).toEqual({ x: 3, y: 4 });
    expect(readout.distanceMm).toBe(5);
    expect(coordinateReadout({ x: 1, y: 2 }).relative).toEqual({ x: 1, y: 2 });
  });

  test('preferences: grid style/visibility normalise junk-tolerantly', () => {
    const prefs = normalizePcbPreferences({ gridStyle: 'lines', showGrid: false, showRulers: 'x' });
    expect(prefs.gridStyle).toBe('lines');
    expect(prefs.showGrid).toBe(false);
    expect(prefs.showRulers).toBe(true);
    expect(normalizePcbPreferences(null).gridStyle).toBe('dots');
  });
});
