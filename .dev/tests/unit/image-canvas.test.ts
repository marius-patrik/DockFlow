import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  birdsEyeCanvasZoom,
  canvasGridDash,
  canvasGridSegments,
  canvasPixelGridSegments,
  canvasPixelGridVisible,
  canvasScreenModeChrome,
  canvasSizeAnchorOffset,
  canvasStatusReadout,
  canvasVisibleRect,
  canvasZoomStep,
  checkerboardCell,
  clampCanvasPan,
  clampCanvasZoom,
  createGuide,
  deleteGuide,
  documentTabLabel,
  fillCanvasZoom,
  fitCanvasZoom,
  flickPanDistance,
  formatCanvasZoom,
  gridLinePositions,
  guideLayoutPositions,
  moveGuide,
  navigatorViewBox,
  nextCanvasScreenMode,
  normalizeCanvasExtras,
  normalizeViewRotation,
  parseCanvasZoomPercent,
  printSizeCanvasZoom,
  resolveCanvasGridSettings,
  revealAllBounds,
  rulerReading,
  scrubbyCanvasZoom,
  snapCanvasPoint,
  toggleCanvasExtra,
  trimAlphaBounds,
} from '@dockflow/plugin-image/functions/image-canvas';
describe('image canvas surfaces (§2, PLAN 94)', () => {
  test('zoom clamps to 0.1%–12800% and steps through Photoshop stops', () => {
    expect(clampCanvasZoom(0)).toBe(0.001);
    expect(clampCanvasZoom(1000)).toBe(128);
    expect(clampCanvasZoom(Number.NaN)).toBe(1);
    expect(canvasZoomStep(1, 1)).toBe(1.5);
    expect(canvasZoomStep(1, -1)).toBe(0.75);
    expect(canvasZoomStep(128, 1)).toBe(128);
    expect(canvasZoomStep(0.001, -1)).toBe(0.001);
    expect(scrubbyCanvasZoom(1, 200)).toBeCloseTo(Math.E, 10);
    expect(scrubbyCanvasZoom(1, -200)).toBeCloseTo(1 / Math.E, 10);
  });

  test('zoom percent field formats, parses, and gates the pixel grid', () => {
    expect(formatCanvasZoom(0.001)).toBe('0.1%');
    expect(formatCanvasZoom(1)).toBe('100%');
    expect(formatCanvasZoom(128)).toBe('12800%');
    expect(parseCanvasZoomPercent('50%')).toBe(0.5);
    expect(parseCanvasZoomPercent(' 12.5 ')).toBe(0.125);
    expect(parseCanvasZoomPercent('2x')).toBe(2);
    expect(parseCanvasZoomPercent('fit')).toBeNull();
    expect(canvasPixelGridVisible(5)).toBe(false);
    expect(canvasPixelGridVisible(6)).toBe(true);
  });

  test('fit, fill, print-size and bird’s-eye zooms', () => {
    const doc = { width: 1000, height: 500 };
    const viewport = { width: 500, height: 500 };
    expect(fitCanvasZoom(doc, viewport)).toBe(0.5);
    expect(fitCanvasZoom(doc, viewport, 50)).toBe(0.4);
    expect(fillCanvasZoom(doc, viewport)).toBe(1);
    expect(printSizeCanvasZoom(300, 96)).toBeCloseTo(0.32, 10);
    expect(birdsEyeCanvasZoom(doc, viewport, 2)).toBe(0.5);
    expect(birdsEyeCanvasZoom(doc, viewport, 0.25)).toBe(0.25);
  });

  test('navigator visible rect and thumbnail view box', () => {
    const doc = { width: 1000, height: 500 };
    const visible = canvasVisibleRect(doc, { width: 500, height: 500 }, 1, {
      panX: 0,
      panY: 0,
    });
    expect(visible).toEqual({ x: 250, y: 0, width: 500, height: 500 });
    expect(navigatorViewBox(doc, { width: 200, height: 100 }, visible)).toEqual({
      x: 50,
      y: 0,
      width: 100,
      height: 100,
    });
    const panned = canvasVisibleRect(doc, { width: 500, height: 500 }, 1, {
      panX: 10000,
      panY: 0,
    });
    expect(panned.x).toBe(0);
  });

  test('rotate view normalises and snaps; flick pan decays analytically', () => {
    expect(normalizeViewRotation(270)).toBe(-90);
    expect(normalizeViewRotation(-180)).toBe(180);
    expect(normalizeViewRotation(47, true)).toBe(45);
    expect(normalizeViewRotation(360)).toBe(0);
    expect(flickPanDistance(1, 0)).toBe(0);
    expect(flickPanDistance(1, 2000)).toBeGreaterThan(249);
    expect(flickPanDistance(1, 2000)).toBeLessThan(250);
    expect(flickPanDistance(-2, 2000)).toBeLessThan(-499);
  });

  test('pan clamp honours overscroll; ruler origin offsets readings', () => {
    const doc = { width: 1000, height: 500 };
    const viewport = { width: 500, height: 500 };
    expect(clampCanvasPan({ panX: 400, panY: 50 }, doc, viewport, 1, false)).toEqual({
      panX: 250,
      panY: 0,
    });
    expect(clampCanvasPan({ panX: 400, panY: 50 }, doc, viewport, 1, true)).toEqual({
      panX: 400,
      panY: 50,
    });
    expect(rulerReading(250, 100)).toBe(150);
  });

  test('guides create, move, lock-refuse, delete and lay out', () => {
    const doc = { width: 1200, height: 800 };
    const guide = createGuide('g1', 'vertical', 9999, doc);
    expect(guide.position).toBe(1200);
    const moved = moveGuide([guide], 'g1', 300, doc);
    expect(moved.ok).toBe(true);
    if (moved.ok) expect(moved.guides[0]?.position).toBe(300);
    const locked = [{ ...guide, locked: true }];
    const refused = moveGuide(locked, 'g1', 300, doc);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.reason).toBe('guide-locked');
    expect(deleteGuide(locked, 'g1').ok).toBe(false);
    const missing = deleteGuide([guide], 'nope');
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.reason).toBe('guide-missing');
    const layout = guideLayoutPositions({
      width: 1200,
      height: 800,
      columns: 2,
      rows: 1,
      gutterPx: 20,
      marginPx: 10,
    });
    const vertical = layout
      .filter((entry) => entry.orientation === 'vertical')
      .map((entry) => entry.position);
    expect(vertical).toEqual([10, 590, 610, 1190]);
    const horizontal = layout
      .filter((entry) => entry.orientation === 'horizontal')
      .map((entry) => entry.position);
    expect(horizontal).toEqual([10, 790]);
  });

  test('grid lines and snapping to guides, grid, layers and bounds', () => {
    expect(gridLinePositions(100, 40, 2)).toEqual([20, 40, 60, 80]);
    const doc = { width: 1000, height: 500 };
    const guides = [
      createGuide('v', 'vertical', 100, doc),
      createGuide('h', 'horizontal', 50, doc),
    ];
    const snapped = snapCanvasPoint({ x: 103, y: 47 }, { document: doc, guides });
    expect(snapped.point).toEqual({ x: 100, y: 50 });
    expect(snapped.snappedXTo).toBe(100);
    const gridded = snapCanvasPoint(
      { x: 148, y: 252 },
      { document: doc, gridEveryPx: 50, thresholdPx: 6 },
    );
    expect(gridded.point).toEqual({ x: 150, y: 250 });
    const layered = snapCanvasPoint(
      { x: 203, y: 497 },
      { document: doc, layerEdgesX: [200], thresholdPx: 6 },
    );
    expect(layered.point).toEqual({ x: 200, y: 500 });
    const disabled = snapCanvasPoint({ x: 103, y: 47 }, { document: doc, guides, disabled: true });
    expect(disabled.point).toEqual({ x: 103, y: 47 });
    expect(disabled.snappedXTo).toBeNull();
  });

  test('extras toggles, screen modes and checkerboard', () => {
    const extras = normalizeCanvasExtras({ grid: false, junk: true });
    expect(extras.grid).toBe(false);
    expect(extras.guides).toBe(true);
    expect(toggleCanvasExtra(extras, 'grid').grid).toBe(true);
    expect(nextCanvasScreenMode('standard')).toBe('full-screen-menu');
    expect(nextCanvasScreenMode('full-screen')).toBe('standard');
    expect(canvasScreenModeChrome('full-screen')).toEqual({ menuBar: false, panels: false });
    expect(canvasScreenModeChrome('full-screen-menu')).toEqual({ menuBar: true, panels: false });
    expect(checkerboardCell(0, 0, 8)).toBe(0);
    expect(checkerboardCell(8, 0, 8)).toBe(1);
    expect(checkerboardCell(8, 8, 8)).toBe(0);
  });

  test('canvas-size anchor, trim and reveal-all bounds', () => {
    const oldSize = { width: 100, height: 100 };
    const newSize = { width: 200, height: 160 };
    expect(canvasSizeAnchorOffset(oldSize, newSize, 0)).toEqual({ x: 0, y: 0 });
    expect(canvasSizeAnchorOffset(oldSize, newSize, 4)).toEqual({ x: 50, y: 30 });
    expect(canvasSizeAnchorOffset(oldSize, newSize, 8)).toEqual({ x: 100, y: 60 });
    const alpha = [0, 0, 0, 0, 0, 255, 255, 0, 0, 0, 0, 0];
    expect(trimAlphaBounds(alpha, 4, 3)).toEqual({ x: 1, y: 1, width: 2, height: 1 });
    expect(trimAlphaBounds([0, 0, 0, 0], 2, 2)).toBeNull();
    expect(
      revealAllBounds({ width: 100, height: 100 }, [
        { x: -10, y: 20, width: 50, height: 50 },
        { x: 80, y: 90, width: 50, height: 50 },
      ]),
    ).toEqual({ x: -10, y: 0, width: 140, height: 140 });
  });

  test('status-bar readout and document-tab indicators', () => {
    expect(
      canvasStatusReadout({
        width: 1000,
        height: 500,
        resolutionPpi: 300,
        zoom: 0.5,
        flatBytes: 2_000_000,
        layeredBytes: 12_500_000,
        colourProfile: 'Adobe RGB (1998)',
        currentTool: 'brush',
      }),
    ).toEqual({
      dimensions: '1000 x 500 px',
      resolution: '300 ppi',
      zoom: '50%',
      documentSizes: '2.0M/12.5M',
      colourProfile: 'Adobe RGB (1998)',
      currentTool: 'brush',
    });
    expect(
      documentTabLabel({
        name: 'poster.psd',
        modified: true,
        colourMode: 'RGB',
        bitDepth: 16,
        artboardCount: 3,
        cloudState: 'synced',
      }),
    ).toBe('poster.psd* (RGB/16, 3 artboards, synced)');
  });
});

describe('image canvas grid overlay (§2, PLAN 63)', () => {
  test('grid settings resolve from guidesGridSlices preferences with stock fallbacks', () => {
    expect(resolveCanvasGridSettings(undefined)).toEqual({
      colour: '#c8c8c8',
      style: 'lines',
      everyPx: 25,
      subdivisions: 4,
    });
    expect(
      resolveCanvasGridSettings({
        guidesGridSlices: {
          gridColour: '#00ff00',
          gridStyle: 'dashed',
          gridlineEveryPx: 50,
          subdivisions: 5,
        },
      }),
    ).toEqual({ colour: '#00ff00', style: 'dashed', everyPx: 50, subdivisions: 5 });
    expect(
      resolveCanvasGridSettings({
        guidesGridSlices: {
          gridColour: 'red',
          gridStyle: 'wavy',
          gridlineEveryPx: 99999,
          subdivisions: 0,
        },
      }),
    ).toEqual({ colour: '#c8c8c8', style: 'lines', everyPx: 1000, subdivisions: 1 });
    expect(canvasGridDash('lines', true)).toEqual([]);
    expect(canvasGridDash('dashed', true)).toEqual([6, 4]);
    expect(canvasGridDash('dashed', false)).toEqual([3, 3]);
    expect(canvasGridDash('dots', false)).toEqual([1, 3]);
  });

  test('grid segments clip to the visible rect and mark major lines', () => {
    const doc = { width: 200, height: 100 };
    const segments = canvasGridSegments(
      doc,
      { everyPx: 50, subdivisions: 2 },
      { x: 40, y: 0, width: 90, height: 100 },
      1,
    );
    const vertical = segments.filter((segment) => segment.x1 === segment.x2);
    expect(vertical.map((segment) => [segment.x1, segment.major])).toEqual([
      [50, true],
      [75, false],
      [100, true],
      [125, false],
    ]);
    expect(vertical[0]).toEqual({ x1: 50, y1: 0, x2: 50, y2: 100, major: true });
    const horizontal = segments.filter((segment) => segment.y1 === segment.y2);
    expect(horizontal.map((segment) => [segment.y1, segment.major])).toEqual([
      [25, false],
      [50, true],
      [75, false],
    ]);
    expect(horizontal[0]?.x1).toBe(40);
    expect(horizontal[0]?.x2).toBe(130);
  });

  test('grid density guard drops minor lines, then the whole grid, as zoom falls', () => {
    const doc = { width: 1000, height: 1000 };
    const visible = { x: 0, y: 0, width: 1000, height: 1000 };
    const settings = { everyPx: 25, subdivisions: 4 };
    const full = canvasGridSegments(doc, settings, visible, 1);
    expect(full.some((segment) => !segment.major)).toBe(true);
    const majorOnly = canvasGridSegments(doc, settings, visible, 0.2);
    expect(majorOnly.length).toBeGreaterThan(0);
    expect(majorOnly.every((segment) => segment.major)).toBe(true);
    expect(canvasGridSegments(doc, settings, visible, 0.05)).toEqual([]);
    expect(canvasGridSegments(doc, settings, { x: 2000, y: 0, width: 10, height: 10 }, 1)).toEqual(
      [],
    );
  });

  test('pixel grid draws per-pixel lines only above 500% and refuses junk spans', () => {
    const doc = { width: 100, height: 80 };
    const visible = { x: 10.2, y: 5.6, width: 3.5, height: 2.5 };
    expect(canvasPixelGridSegments(doc, visible, 5)).toEqual([]);
    const segments = canvasPixelGridSegments(doc, visible, 6);
    expect(segments).toEqual([
      { x1: 11, y1: 5.6, x2: 11, y2: 8.1, major: false },
      { x1: 12, y1: 5.6, x2: 12, y2: 8.1, major: false },
      { x1: 13, y1: 5.6, x2: 13, y2: 8.1, major: false },
      { x1: 10.2, y1: 6, x2: 13.7, y2: 6, major: false },
      { x1: 10.2, y1: 7, x2: 13.7, y2: 7, major: false },
      { x1: 10.2, y1: 8, x2: 13.7, y2: 8, major: false },
    ]);
    expect(
      canvasPixelGridSegments(
        { width: 9000, height: 10 },
        { x: 0, y: 0, width: 9000, height: 10 },
        6,
      ),
    ).toEqual([]);
  });
});
