import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  applyArtboardResize,
  artboardResizeCursor,
  artboardResizeHandles,
  artboardResizeReadout,
  hitTestArtboardResizeHandle,
  resizeArtboardByHandle,
} from '../../../plugins/vector/functions/illustrator/artboard-resize';
import { createDocument } from '../../../plugins/vector/functions/illustrator/model';
const board = { x: 100, y: 50, width: 800, height: 600 };

describe('artboard resize handles', () => {
  test('eight handles at corners and edge midpoints, with cursors', () => {
    const handles = artboardResizeHandles(board);
    expect(handles).toHaveLength(8);
    expect(handles.find((h) => h.handle === 'nw')?.point).toEqual({ x: 100, y: 50 });
    expect(handles.find((h) => h.handle === 'se')?.point).toEqual({ x: 900, y: 650 });
    expect(handles.find((h) => h.handle === 'n')?.point).toEqual({ x: 500, y: 50 });
    expect(handles.find((h) => h.handle === 'w')?.point).toEqual({ x: 100, y: 350 });
    expect(artboardResizeCursor('nw')).toBe('nwse-resize');
    expect(artboardResizeCursor('ne')).toBe('nesw-resize');
    expect(artboardResizeCursor('s')).toBe('ns-resize');
    expect(artboardResizeCursor('e')).toBe('ew-resize');
  });

  test('hit test picks nearest handle within tolerance, corners win ties', () => {
    expect(hitTestArtboardResizeHandle(board, { x: 904, y: 646 }, 8)).toBe('se');
    expect(hitTestArtboardResizeHandle(board, { x: 500, y: 53 }, 8)).toBe('n');
    expect(hitTestArtboardResizeHandle(board, { x: 500, y: 350 }, 8)).toBeNull();
    // Tiny board: point equidistant from corner and edge midpoint, corner wins.
    const tiny = { x: 0, y: 0, width: 4, height: 4 };
    expect(hitTestArtboardResizeHandle(tiny, { x: 1, y: 0 }, 3)).toBe('nw');
  });
});

describe('resizeArtboardByHandle', () => {
  test('corner drag anchors the opposite corner', () => {
    expect(resizeArtboardByHandle(board, 'se', { x: 1000, y: 800 })).toEqual({
      x: 100,
      y: 50,
      width: 900,
      height: 750,
    });
    expect(resizeArtboardByHandle(board, 'nw', { x: 0, y: 0 })).toEqual({
      x: 0,
      y: 0,
      width: 900,
      height: 650,
    });
  });

  test('side drag moves one edge only', () => {
    expect(resizeArtboardByHandle(board, 'e', { x: 950, y: 999 })).toEqual({
      x: 100,
      y: 50,
      width: 850,
      height: 600,
    });
    expect(resizeArtboardByHandle(board, 'n', { x: 999, y: 20 })).toEqual({
      x: 100,
      y: 20,
      width: 800,
      height: 630,
    });
  });

  test('dragging past the opposite edge clamps at minimum size, never flips', () => {
    expect(resizeArtboardByHandle(board, 'e', { x: 0, y: 350 })).toEqual({
      x: 100,
      y: 50,
      width: 1,
      height: 600,
    });
    expect(
      resizeArtboardByHandle(board, 'nw', { x: 5000, y: 5000 }, { minWidth: 50, minHeight: 40 }),
    ).toEqual({ x: 850, y: 610, width: 50, height: 40 });
  });

  test('Alt resizes symmetrically about the centre', () => {
    const resized = resizeArtboardByHandle(board, 'e', { x: 1000, y: 350 }, { fromCentre: true });
    expect(resized).toEqual({ x: 0, y: 50, width: 1000, height: 600 });
    expect(resized.x + resized.width / 2).toBe(board.x + board.width / 2);
  });

  test('Shift constrains proportions on corner and side handles', () => {
    const corner = resizeArtboardByHandle(
      board,
      'se',
      { x: 1300, y: 700 },
      { constrainProportions: true },
    );
    expect(corner.width / corner.height).toBeCloseTo(800 / 600);
    expect(corner.width).toBe(1200);
    const side = resizeArtboardByHandle(
      board,
      'e',
      { x: 1300, y: 350 },
      { constrainProportions: true },
    );
    expect(side).toEqual({ x: 100, y: 50, width: 1200, height: 900 });
    const centred = resizeArtboardByHandle(
      board,
      'se',
      { x: 1300, y: 950 },
      { constrainProportions: true, fromCentre: true },
    );
    expect(centred.width / centred.height).toBeCloseTo(800 / 600);
    expect(centred.x + centred.width / 2).toBe(500);
    expect(centred.y + centred.height / 2).toBe(350);
  });

  test('snap rounds dragged edges to the increment', () => {
    expect(resizeArtboardByHandle(board, 'se', { x: 1003, y: 797 }, { snap: 10 })).toEqual({
      x: 100,
      y: 50,
      width: 900,
      height: 750,
    });
  });

  test('non-finite drag point leaves the board unchanged', () => {
    expect(resizeArtboardByHandle(board, 'se', { x: Number.NaN, y: 0 })).toEqual(board);
  });

  test('property: anchor edge and minimum size hold for seeded drags', () => {
    let seed = 42;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let i = 0; i < 200; i++) {
      const point = { x: random() * 2000 - 500, y: random() * 2000 - 500 };
      const resized = resizeArtboardByHandle(board, 'se', point, {
        minWidth: 10,
        minHeight: 10,
      });
      expect(resized.x).toBe(board.x);
      expect(resized.y).toBe(board.y);
      expect(resized.width).toBeGreaterThanOrEqual(10);
      expect(resized.height).toBeGreaterThanOrEqual(10);
      const centred = resizeArtboardByHandle(board, 'nw', point, { fromCentre: true });
      expect(centred.x + centred.width / 2).toBeCloseTo(500);
      expect(centred.y + centred.height / 2).toBeCloseTo(350);
    }
  });
});

describe('readout and document apply', () => {
  test('live dimension readout trims to two decimals', () => {
    expect(artboardResizeReadout({ x: 0, y: 0, width: 800, height: 600.5 })).toEqual({
      width: 800,
      height: 600.5,
      label: '800 × 600.5 pt',
    });
    expect(artboardResizeReadout(board, 'mm').label).toBe('800 × 600 mm');
  });

  test('apply resizes only the named board; unknown id is a no-op', () => {
    const doc = createDocument('t');
    const resized = applyArtboardResize(doc, 'artboard-1', 'se', { x: 1000, y: 800 });
    expect(resized.artboards[0]).toMatchObject({ x: 0, y: 0, width: 1000, height: 800 });
    expect(resized.nodes).toBe(doc.nodes);
    expect(applyArtboardResize(doc, 'missing', 'se', { x: 1, y: 1 })).toBe(doc);
  });
});
