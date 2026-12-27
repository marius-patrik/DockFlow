import { describe, expect, test } from 'bun:test';
import {
  decodePng,
  diffImage,
  diffPng,
  dominantColourRatio,
  encodePng,
  evaluateVisual,
  type PngImage,
} from '../../scripts/visual-regression';

function image(width: number, height: number, fill: [number, number, number, number]): PngImage {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set(fill, i * 4);
  return { width, height, data };
}

describe('visual regression PNG codec', () => {
  test('round-trips RGBA pixels', () => {
    const source = image(3, 2, [10, 20, 30, 255]);
    source.data.set([200, 100, 50, 128], 4);
    const decoded = decodePng(encodePng(source));
    expect(decoded.width).toBe(3);
    expect(decoded.height).toBe(2);
    expect([...decoded.data]).toEqual([...source.data]);
  });

  test('rejects non-PNG input plainly', () => {
    expect(() => decodePng(new Uint8Array([1, 2, 3]))).toThrow('not a PNG');
  });
});

describe('visual regression diff', () => {
  test('identical frames pass with no bounds', () => {
    const frame = image(4, 4, [0, 0, 0, 255]);
    const diff = diffPng(frame, frame);
    expect(diff.changedPixels).toBe(0);
    expect(diff.bounds).toBeNull();
    expect(evaluateVisual(diff).ok).toBe(true);
  });

  test('channel tolerance absorbs anti-aliasing noise', () => {
    const a = image(2, 1, [100, 100, 100, 255]);
    const b = image(2, 1, [105, 100, 100, 255]);
    expect(diffPng(a, b).changedPixels).toBe(0);
  });

  test('changed pixels report ratio, delta and bounds', () => {
    const a = image(4, 4, [0, 0, 0, 255]);
    const b = image(4, 4, [0, 0, 0, 255]);
    b.data.set([255, 0, 0, 255], (1 * 4 + 2) * 4);
    const diff = diffPng(a, b);
    expect(diff.changedPixels).toBe(1);
    expect(diff.changedRatio).toBeCloseTo(1 / 16);
    expect(diff.maxChannelDelta).toBe(255);
    expect(diff.bounds).toEqual({ x: 2, y: 1, width: 1, height: 1 });
    expect(evaluateVisual(diff).ok).toBe(false);
  });

  test('size mismatch fails plainly', () => {
    expect(() => diffPng(image(2, 2, [0, 0, 0, 255]), image(3, 2, [0, 0, 0, 255]))).toThrow(
      'size mismatch',
    );
  });

  test('dominant colour ratio detects blank frames', () => {
    expect(dominantColourRatio(image(4, 4, [255, 255, 255, 255]))).toBe(1);
    const varied = image(2, 1, [0, 0, 0, 255]);
    varied.data.set([255, 255, 255, 255], 4);
    expect(dominantColourRatio(varied)).toBe(0.5);
  });

  test('diff image marks changed pixels red', () => {
    const a = image(2, 1, [0, 0, 0, 255]);
    const b = image(2, 1, [0, 0, 0, 255]);
    b.data.set([255, 255, 255, 255], 0);
    const out = diffImage(a, b);
    expect([...out.data.subarray(0, 4)]).toEqual([255, 0, 0, 255]);
  });
});
