import { describe, expect, test } from 'bun:test';
import { MAX_SCALE, MIN_SCALE } from '../../../packages/client/src/lib/kicad/board-canvas';
import { zoomAtPoint } from '../../../packages/client/src/lib/kicad/board-canvas-zoom-at-point';
import { boardToScreen } from '../../../packages/client/src/lib/kicad/board-to-screen';
import { cycleLayer } from '../../../packages/client/src/lib/kicad/cycle-layer';
import { dragBoxMode } from '../../../packages/client/src/lib/kicad/drag-box-mode';
import { dragBoxRect } from '../../../packages/client/src/lib/kicad/drag-box-rect';
import { isClickTravel } from '../../../packages/client/src/lib/kicad/is-click-travel';
import { normalizeLayerPair } from '../../../packages/client/src/lib/kicad/normalize-layer-pair';
import { panBy } from '../../../packages/client/src/lib/kicad/pan-by';
import { screenToBoard } from '../../../packages/client/src/lib/kicad/screen-to-board';
import { swapLayerPair } from '../../../packages/client/src/lib/kicad/swap-layer-pair';

const view = { x: 30, y: 40, scale: 6 };

describe('board canvas view maths (slice 44)', () => {
  test('screen↔board round-trips, plain and flipped', () => {
    for (const flipped of [false, true]) {
      const screen = boardToScreen(view, [12.5, 7.25], flipped, 50);
      const back = screenToBoard(view, screen, flipped, 50);
      expect(back[0]).toBeCloseTo(12.5, 9);
      expect(back[1]).toBeCloseTo(7.25, 9);
    }
    // Flip mirrors about the axis: 40mm is 20mm left of 50, lands where 60 did.
    expect(boardToScreen(view, [40, 0], true, 50)[0]).toBe(boardToScreen(view, [60, 0])[0]);
  });

  test('anchored zoom keeps the board point under the cursor fixed', () => {
    for (const flipped of [false, true]) {
      const anchor: [number, number] = [321, 234];
      const before = screenToBoard(view, anchor, flipped, 50);
      const zoomed = zoomAtPoint(view, anchor, 1.7, flipped, 50);
      const after = screenToBoard(zoomed, anchor, flipped, 50);
      expect(after[0]).toBeCloseTo(before[0], 9);
      expect(after[1]).toBeCloseTo(before[1], 9);
      expect(zoomed.scale).toBeCloseTo(10.2, 9);
    }
    expect(zoomAtPoint(view, [0, 0], 1e9).scale).toBe(MAX_SCALE);
    expect(zoomAtPoint(view, [0, 0], 1e-9).scale).toBe(MIN_SCALE);
    expect(zoomAtPoint(view, [0, 0], Number.NaN).scale).toBe(view.scale);
  });

  test('pan shifts origin only', () => {
    expect(panBy(view, 15, -5)).toEqual({ x: 45, y: 35, scale: 6 });
  });

  test('layer cycling wraps both ways, junk current starts at an end', () => {
    const layers = ['F.Cu', 'In1.Cu', 'In2.Cu', 'B.Cu'];
    expect(cycleLayer(layers, 'F.Cu', 1)).toBe('In1.Cu');
    expect(cycleLayer(layers, 'B.Cu', 1)).toBe('F.Cu');
    expect(cycleLayer(layers, 'F.Cu', -1)).toBe('B.Cu');
    expect(cycleLayer(layers, 'Nope', 1)).toBe('F.Cu');
    expect(cycleLayer(layers, 'Nope', -1)).toBe('B.Cu');
    expect(cycleLayer([], 'F.Cu', 1)).toBe('F.Cu');
  });

  test('layer pair swap + junk-tolerant normalise', () => {
    expect(swapLayerPair({ primary: 'F.Cu', secondary: 'B.Cu' })).toEqual({
      primary: 'B.Cu',
      secondary: 'F.Cu',
    });
    const layers = ['F.Cu', 'In1.Cu', 'B.Cu'];
    expect(normalizeLayerPair(null, layers)).toEqual({ primary: 'F.Cu', secondary: 'In1.Cu' });
    expect(normalizeLayerPair({ primary: 'B.Cu', secondary: 'B.Cu' }, layers)).toEqual({
      primary: 'B.Cu',
      secondary: 'F.Cu',
    });
    expect(normalizeLayerPair({ primary: 'junk', secondary: 42 }, layers)).toEqual({
      primary: 'F.Cu',
      secondary: 'In1.Cu',
    });
  });

  test('drag box: left→right contain, right→left intersect, rect normalised', () => {
    expect(dragBoxMode([0, 0], [10, 5])).toBe('contain');
    expect(dragBoxMode([10, 5], [0, 0])).toBe('intersect');
    expect(dragBoxRect([10, 5], [0, 0])).toEqual({ minX: 0, minY: 0, maxX: 10, maxY: 5 });
    expect(isClickTravel([100, 100], [102, 101])).toBe(true);
    expect(isClickTravel([100, 100], [130, 100])).toBe(false);
  });
});
