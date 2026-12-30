import { describe, expect, test } from 'bun:test';
import {
  birdsEyeCanvasZoom,
  canvasGridDash,
  canvasGridSegments,
  canvasPixelGridSegments,
  canvasAbsoluteZoom,
  canvasFitScale,
  canvasPixelGridVisible,
  canvasScreenModeChrome,
  canvasSizeAnchorOffset,
  canvasStatusReadout,
  canvasViewZoomForAbsolute,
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
  navigatorPanForPoint,
  navigatorSliderZoom,
  navigatorThumbnailSize,
  navigatorViewBox,
  navigatorViewZoomForBoxFraction,
  navigatorZoomSliderPosition,
  nextCanvasScreenMode,
  normalizeCanvasExtras,
  normalizeViewRotation,
  parseCanvasZoomPercent,
  printSizeCanvasZoom,
  resolveCanvasGridSettings,
  resolveNavigatorBoxColour,
  revealAllBounds,
  rulerReading,
  scrubbyCanvasZoom,
  snapCanvasPoint,
  toggleCanvasExtra,
  trimAlphaBounds,
} from '../../../packages/client/src/lib/image-canvas';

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

describe('image navigator surface (§2, PLAN 63)', () => {
  test('navigator fit scale and absolute/view zoom convert both ways', () => {
    const doc = { width: 1000, height: 500 };
    const viewport = { width: 800, height: 800 };
    expect(canvasFitScale(doc, viewport)).toBe(0.8);
    // Fit view (zoom 1) shows the document at 80% absolute.
    expect(canvasAbsoluteZoom(1, 0.8)).toBe(0.8);
    expect(canvasViewZoomForAbsolute(1, 0.8)).toBe(1.25);
    expect(canvasAbsoluteZoom(canvasViewZoomForAbsolute(2, 0.8), 0.8)).toBe(2);
    expect(canvasViewZoomForAbsolute(1000, 0.8)).toBe(128);
  });

  test('navigator thumbnail keeps document aspect inside its box', () => {
    expect(
      navigatorThumbnailSize({ width: 1000, height: 500 }, { width: 192, height: 192 }),
    ).toEqual({
      width: 192,
      height: 96,
    });
    expect(
      navigatorThumbnailSize({ width: 500, height: 1000 }, { width: 192, height: 192 }),
    ).toEqual({
      width: 96,
      height: 192,
    });
  });

  test('navigator drag centres the pointed document point', () => {
    const doc = { width: 1000, height: 500 };
    // Centre point needs no pan; a point left of centre pans right.
    expect(navigatorPanForPoint(doc, 2, { x: 500, y: 250 })).toEqual({ panX: 0, panY: 0 });
    expect(navigatorPanForPoint(doc, 2, { x: 250, y: 250 })).toEqual({ panX: 500, panY: 0 });
    // Out-of-document pointers clamp to the edge, never beyond.
    expect(navigatorPanForPoint(doc, 1, { x: -50, y: 9999 })).toEqual({ panX: 500, panY: -250 });
    // The centred point is the middle of the visible rect it produces.
    const pan = navigatorPanForPoint(doc, 2, { x: 250, y: 125 });
    const visible = canvasVisibleRect(doc, { width: 400, height: 400 }, 2, pan);
    expect(visible.x + visible.width / 2).toBe(250);
    expect(visible.y + visible.height / 2).toBe(125);
  });

  test('navigator view-box resize zooms to the dragged fraction', () => {
    const doc = { width: 1000, height: 500 };
    const viewport = { width: 800, height: 800 };
    // Whole document visible = fit view zoom 1; half width doubles it.
    expect(navigatorViewZoomForBoxFraction(doc, viewport, 1)).toBe(1);
    expect(navigatorViewZoomForBoxFraction(doc, viewport, 0.5)).toBe(2);
    expect(navigatorViewZoomForBoxFraction(doc, viewport, 0.25)).toBe(4);
    // Dragging past the thumbnail never zooms out beyond fit.
    expect(navigatorViewZoomForBoxFraction(doc, viewport, 2)).toBe(1);
  });

  test('navigator zoom slider is logarithmic and round-trips', () => {
    expect(navigatorSliderZoom(0)).toBe(0.001);
    expect(navigatorSliderZoom(1)).toBe(128);
    expect(navigatorZoomSliderPosition(0.001)).toBe(0);
    expect(navigatorZoomSliderPosition(128)).toBe(1);
    for (const zoom of [0.01, 0.5, 1, 4, 32]) {
      expect(navigatorSliderZoom(navigatorZoomSliderPosition(zoom))).toBeCloseTo(zoom, 10);
    }
    // Equal travel, equal ratio: midpoint is the geometric mean.
    expect(navigatorSliderZoom(0.5)).toBeCloseTo(Math.sqrt(0.001 * 128), 10);
  });

  test('navigator box colour follows the guides preference, junk falls back', () => {
    expect(resolveNavigatorBoxColour({ guidesGridSlices: { guideColour: '#00ffff' } })).toBe(
      '#00ffff',
    );
    expect(resolveNavigatorBoxColour({ guidesGridSlices: { guideColour: 'red' } })).toBe('#ff0000');
    expect(resolveNavigatorBoxColour(undefined)).toBe('#ff0000');
    expect(resolveNavigatorBoxColour(null)).toBe('#ff0000');
  });
});
