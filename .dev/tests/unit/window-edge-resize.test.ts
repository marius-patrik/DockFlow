import { describe, expect, test } from 'bun:test';
import { snapWindowRect } from '../../../packages/client/src/lib/snap-window-rect';
import { windowResizeDirection } from '../../../packages/client/src/lib/window-resize-direction';

describe('windowResizeDirection', () => {
  const size = { width: 1280, height: 800 };
  test('edges and corners inside the zone', () => {
    expect(windowResizeDirection({ x: 640, y: 2 }, size, 6)).toBe('North');
    expect(windowResizeDirection({ x: 640, y: 798 }, size, 6)).toBe('South');
    expect(windowResizeDirection({ x: 2, y: 400 }, size, 6)).toBe('West');
    expect(windowResizeDirection({ x: 1278, y: 400 }, size, 6)).toBe('East');
    expect(windowResizeDirection({ x: 2, y: 2 }, size, 6)).toBe('NorthWest');
    expect(windowResizeDirection({ x: 1278, y: 798 }, size, 6)).toBe('SouthEast');
  });
  test('interior and zero zone never resize', () => {
    expect(windowResizeDirection({ x: 640, y: 400 }, size, 6)).toBeNull();
    expect(windowResizeDirection({ x: 0, y: 0 }, size, 0)).toBeNull();
  });
  test('zone is adjustable', () => {
    expect(windowResizeDirection({ x: 20, y: 400 }, size, 6)).toBeNull();
    expect(windowResizeDirection({ x: 20, y: 400 }, size, 32)).toBe('West');
  });
});

describe('snapWindowRect', () => {
  const monitor = { x: 0, y: 0, width: 1920, height: 1080 };
  test('snaps each edge within distance', () => {
    expect(snapWindowRect({ x: 8, y: 200, width: 800, height: 600 }, monitor, 12).x).toBe(0);
    expect(snapWindowRect({ x: 1112, y: 200, width: 800, height: 600 }, monitor, 12).x).toBe(1120);
    expect(snapWindowRect({ x: 200, y: 5, width: 800, height: 600 }, monitor, 12).y).toBe(0);
    expect(snapWindowRect({ x: 200, y: 472, width: 800, height: 600 }, monitor, 12).y).toBe(480);
  });
  test('outside distance and zero distance leave the rect alone', () => {
    const rect = { x: 100, y: 100, width: 800, height: 600 };
    expect(snapWindowRect(rect, monitor, 12)).toEqual(rect);
    expect(snapWindowRect({ ...rect, x: 4 }, monitor, 0).x).toBe(4);
  });
});
