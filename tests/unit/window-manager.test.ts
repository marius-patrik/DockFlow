import { describe, expect, test } from 'bun:test';
import { computeTilingRects, tilingSplitTree } from '@/lib/window-manager/compute-tiling-rects';
import { directionalNeighbor } from '@/lib/window-manager/directional-neighbor';
import { clampWindowRect, snapRect, snapZoneAtPoint } from '@/lib/window-manager/snap-rect';
import {
  defaultWindowsMeta,
  nextWorkspace,
  parseWindowsMeta,
} from '@/lib/window-manager/workspace-model';

const area = { x: 0, y: 0, width: 1000, height: 800 };

describe('computeTilingRects', () => {
  test('columns split evenly with gaps', () => {
    const rects = computeTilingRects('columns', 2, area, 8);
    expect(rects).toEqual([
      { x: 0, y: 0, width: 496, height: 800 },
      { x: 504, y: 0, width: 496, height: 800 },
    ]);
  });
  test('grid 4 is 2x2, grid 5 last row shares', () => {
    const four = computeTilingRects('grid', 4, area);
    expect(four[3]).toEqual({ x: 500, y: 400, width: 500, height: 400 });
    const five = computeTilingRects('grid', 5, area);
    expect(five).toHaveLength(5);
    expect(five[4]).toEqual({ x: 500, y: 400, width: 500, height: 400 });
  });
  test('main-stack ratio and stack split', () => {
    const rects = computeTilingRects('main-stack', 3, area, 0, 0.6);
    expect(rects[0].width).toBe(600);
    expect(rects[1]).toEqual({ x: 600, y: 0, width: 400, height: 400 });
    expect(rects[2].y).toBe(400);
  });
  test('spiral halves alternating axes, last takes rest', () => {
    const rects = computeTilingRects('spiral', 3, area);
    expect(rects[0].width).toBe(500);
    expect(rects[1]).toEqual({ x: 500, y: 0, width: 500, height: 400 });
    expect(rects[2]).toEqual({ x: 500, y: 400, width: 500, height: 400 });
  });
  test('monocle gives every window the full area; zero is empty', () => {
    expect(computeTilingRects('monocle', 2, area)).toEqual([area, area]);
    expect(computeTilingRects('grid', 0, area)).toEqual([]);
  });
  test('split tree mirrors shapes', () => {
    expect(tilingSplitTree('main-stack', 3)).toEqual([
      {},
      { from: 0, direction: 'right' },
      { from: 1, direction: 'below' },
    ]);
    expect(tilingSplitTree('grid', 4)[2]).toEqual({ from: 0, direction: 'below' });
    expect(tilingSplitTree('monocle', 4)).toEqual([{}]);
  });
});

describe('snap', () => {
  test('halves, quarters, full', () => {
    expect(snapRect('left-half', area)).toEqual({ x: 0, y: 0, width: 500, height: 800 });
    expect(snapRect('bottom-right', area)).toEqual({ x: 500, y: 400, width: 500, height: 400 });
    expect(snapRect('full', area)).toEqual(area);
  });
  test('zone at point: edges, corners, centre null', () => {
    expect(snapZoneAtPoint(2, 400, area)).toBe('left-half');
    expect(snapZoneAtPoint(998, 2, area)).toBe('top-right');
    expect(snapZoneAtPoint(500, 2, area)).toBe('full');
    expect(snapZoneAtPoint(500, 400, area)).toBeNull();
  });
  test('clamp keeps rect inside with minimum size', () => {
    expect(clampWindowRect({ x: -50, y: 900, width: 100, height: 100 }, area)).toEqual({
      x: 0,
      y: 640,
      width: 240,
      height: 160,
    });
  });
});

describe('directionalNeighbor', () => {
  const rects = computeTilingRects('grid', 4, area);
  test('right/down from top-left, none left/up', () => {
    expect(directionalNeighbor(rects, 0, 'right')).toBe(1);
    expect(directionalNeighbor(rects, 0, 'down')).toBe(2);
    expect(directionalNeighbor(rects, 0, 'left')).toBe(-1);
    expect(directionalNeighbor(rects, 3, 'up')).toBe(1);
  });
});

describe('workspace model', () => {
  test('junk recovers to defaults', () => {
    expect(parseWindowsMeta(null)).toEqual(defaultWindowsMeta());
    expect(parseWindowsMeta({ workspaces: 'no' }).workspaces).toHaveLength(1);
  });
  test('round-trips valid meta, drops junk fields', () => {
    const meta = defaultWindowsMeta();
    meta.floatGeometry = { chat: { x: 1, y: 2, width: 300, height: 200 } };
    meta.minimized = [{ panelId: 'files', mode: 'floating', rect: null }];
    const parsed = parseWindowsMeta({ ...meta, floatGeometry: { ...meta.floatGeometry, bad: 3 } });
    expect(parsed.floatGeometry.chat.width).toBe(300);
    expect(parsed.floatGeometry.bad).toBeUndefined();
    expect(parsed.minimized[0].panelId).toBe('files');
  });
  test('next workspace picks free number', () => {
    const meta = defaultWindowsMeta();
    expect(nextWorkspace(meta).id).toBe('ws-2');
  });
});
