import { describe, expect, test } from 'bun:test';
import {
  applyMaskDensity,
  calculateChannels,
  colourRangeMask,
  combineSelection,
  decontaminateColours,
  expandContractMask,
  featherMask,
  focusAreaMask,
  invertMask,
  makeMask,
  marchingAntsContour,
  maskFromBytes,
  maskStats,
  maskToBytes,
  quickMaskOverlay,
  refineEdge,
  searchSelectionCases,
  selectionSummary,
  smoothMask,
} from '../../../packages/client/src/lib/image-selection';

function rect(width: number, height: number, x: number, y: number, w: number, h: number) {
  const mask = makeMask(width, height);
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++) mask.data[yy * width + xx] = 1;
  return mask;
}

describe('image selection & masking (§45)', () => {
  test('catalogue search folds diacritics and summary counts', () => {
    expect(selectionSummary().total).toBe(12);
    expect(searchSelectionCases('marching').length).toBe(1);
    expect(searchSelectionCases('').length).toBe(12);
  });

  test('selection algebra exact pixel counts', () => {
    const a = rect(20, 20, 2, 2, 10, 10);
    const b = rect(20, 20, 7, 7, 10, 10);
    expect(maskStats(combineSelection(a, b, 'add')).selectedPixels).toBe(175);
    expect(maskStats(combineSelection(a, b, 'intersect')).selectedPixels).toBe(25);
    expect(maskStats(combineSelection(a, b, 'subtract')).selectedPixels).toBe(75);
    expect(maskStats(combineSelection(a, b, 'xor')).selectedPixels).toBe(150);
    expect(() => combineSelection(a, rect(10, 10, 0, 0, 2, 2), 'add')).toThrow();
  });

  test('feather keeps coverage, expand/contract exact, smooth kills spike', () => {
    const a = rect(20, 20, 5, 5, 10, 10);
    const feathered = featherMask(a, 4);
    expect(maskStats(feathered).partialPixels).toBeGreaterThan(0);
    expect(Math.abs(maskStats(feathered).coverage - 0.25)).toBeLessThan(0.03);
    expect(maskStats(expandContractMask(a, 2)).selectedPixels).toBe(196);
    expect(maskStats(expandContractMask(a, -2)).selectedPixels).toBe(36);
    expect(maskStats(expandContractMask(a, -6)).selectedPixels).toBe(0);
    const spiky = rect(20, 20, 5, 5, 10, 10);
    spiky.data[4 * 20 + 10] = 1;
    expect(smoothMask(spiky).data[4 * 20 + 10]).toBe(0);
  });

  test('refine edge contrast/shift and decontaminate unmultiply', () => {
    const soft = featherMask(rect(20, 20, 5, 5, 10, 10), 6);
    const refined = refineEdge(soft, { radius: 4, smartRadius: true, contrast: 0.5 });
    expect(maskStats(refined).partialPixels).toBeLessThan(maskStats(soft).partialPixels);
    expect(
      maskStats(refineEdge(rect(20, 20, 5, 5, 10, 10), { radius: 0, shiftEdge: 2 })).selectedPixels,
    ).toBe(196);
    const fixed = decontaminateColours(new Uint8Array([150, 100, 100, 255]), makeMask(1, 1, 0.5), {
      r: 200,
      g: 0,
      b: 0,
    });
    expect([...fixed]).toEqual([100, 200, 200, 255]);
  });

  test('colour range and focus area over synthetic disc', () => {
    const width = 40;
    const rgba = new Uint8Array(width * width * 4);
    for (let y = 0; y < width; y++)
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const inside = Math.hypot(x - 20, y - 20) < 10;
        rgba[i * 4] = inside ? 220 : 30;
        rgba[i * 4 + 1] = inside ? 40 : 30;
        rgba[i * 4 + 2] = inside ? 40 : 200;
        rgba[i * 4 + 3] = 255;
      }
    const range = colourRangeMask(rgba, width, width, [{ r: 220, g: 40, b: 40 }], {
      fuzziness: 30,
    });
    expect(range.data[20 * width + 20]!).toBeGreaterThan(0.9);
    expect(range.data[0]!).toBeLessThan(0.1);
    const focus = focusAreaMask(rgba, width, width, { threshold: 0.2 });
    expect(maskStats(focus).coverage).toBeGreaterThan(0.01);
    expect(maskStats(focus).coverage).toBeLessThan(0.6);
  });

  test('channel calculations, density, quick mask, alpha round-trip', () => {
    const half = makeMask(4, 4, 0.5);
    expect(calculateChannels(half, half, { mode: 'multiply' }).data[0]).toBeCloseTo(0.25);
    expect(calculateChannels(half, half, { mode: 'screen' }).data[0]).toBeCloseTo(0.75);
    expect(calculateChannels(half, half, { mode: 'add', scale: 2 }).data[0]).toBeCloseTo(0.5);
    expect(calculateChannels(half, half, { mode: 'difference' }).data[0]).toBeCloseTo(0);
    const a = rect(20, 20, 5, 5, 10, 10);
    expect(applyMaskDensity(a, 0.5).data[0]).toBeCloseTo(0.5);
    expect(applyMaskDensity(a, 0).data[0]).toBeCloseTo(1);
    const overlay = quickMaskOverlay(new Uint8Array(20 * 20 * 4).fill(255), a, {
      colour: { r: 255, g: 0, b: 0 },
      opacity: 0.5,
      indicate: 'masked-areas',
    });
    expect(overlay[1]).toBe(128);
    const restored = maskFromBytes(20, 20, maskToBytes(a));
    expect(maskStats(restored).selectedPixels).toBe(100);
    expect(maskStats(invertMask(a)).selectedPixels).toBe(300);
  });

  test('marching ants contour surrounds rect and inverted rect', () => {
    const a = rect(20, 20, 5, 5, 10, 10);
    expect(marchingAntsContour(a).length).toBeGreaterThanOrEqual(36);
    expect(marchingAntsContour(invertMask(a)).length).toBeGreaterThanOrEqual(36);
    expect(marchingAntsContour(makeMask(10, 10)).length).toBe(0);
    expect(marchingAntsContour(makeMask(10, 10, 1)).length).toBeGreaterThanOrEqual(36);
  });
});
