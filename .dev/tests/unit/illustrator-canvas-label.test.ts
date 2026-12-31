import { describe, expect, test } from 'bun:test';
import { truncateCanvasLabel } from '@dockflow/plugin-vector/functions/illustrator/truncate-canvas-label';

describe('truncateCanvasLabel', () => {
  test('keeps a label that fits its artboard width', () => {
    expect(truncateCanvasLabel('1 · Cover', 200, 11)).toBe('1 · Cover');
  });

  test('ellipsises a long label to the available width', () => {
    const result = truncateCanvasLabel('2 · A very long artboard name here', 66, 11);
    expect(result).toBe('2 · A ver…');
    expect(result.length * 11 * 0.6).toBeLessThanOrEqual(66);
  });

  test('every truncated label fits its width budget', () => {
    for (const width of [8, 20, 40, 80, 160]) {
      const result = truncateCanvasLabel('Artboard with an extremely long name', width, 11);
      expect(result.length * 11 * 0.6).toBeLessThanOrEqual(Math.max(width, 11 * 0.6));
    }
  });

  test('a zero-width slot renders no label', () => {
    expect(truncateCanvasLabel('Cover', 0, 11)).toBe('');
  });
});
