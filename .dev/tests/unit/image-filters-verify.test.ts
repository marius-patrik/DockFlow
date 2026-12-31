import { describe, expect, test } from 'bun:test';
import {
  addNoise,
  averageFilter,
  boxBlur,
  cloudsFilter,
  convolve,
  diffStats,
  filterAvailability,
  filtersSummary,
  gaussianBlur,
  gaussianKernel,
  highPass,
  makeImage,
  maximumFilter,
  medianFilter,
  minimumFilter,
  mixFiltered,
  mosaicFilter,
  offsetFilter,
  searchFiltersCases,
  smartFilterStackOps,
  solarizeFilter,
  surfaceBlur,
  unsharpMask,
} from '@dockflow/plugin-image/functions/image-filters';
import { filtersProbe, verifyFilters } from '../../../packages/server/src/image-filters-verify';

function scene() {
  const img = makeImage(16, 16, 40);
  for (let y = 4; y < 12; y++)
    for (let x = 4; x < 12; x++) {
      const i = (y * 16 + x) * 4;
      img.data[i] = 220;
      img.data[i + 1] = 180;
      img.data[i + 2] = 120;
    }
  return img;
}
const centre = (img: ReturnType<typeof scene>) => img.data[(8 * 16 + 8) * 4]!;

describe('image filters catalogue (§53)', () => {
  test('12 cases, search', () => {
    expect(filtersSummary().total).toBe(12);
    expect(searchFiltersCases('smart').map((c) => c.id)).toContain('smart-filters-fade');
    expect(searchFiltersCases('')).toHaveLength(12);
  });
});

describe('filter maths', () => {
  test('gaussian kernel sums to 1, blur lowers centre', () => {
    expect(gaussianKernel(3).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(centre(gaussianBlur(scene(), 3))).toBeLessThan(220);
    expect(centre(boxBlur(scene(), 2))).toBeLessThanOrEqual(220);
    expect(centre(averageFilter(scene()))).toBeGreaterThan(40);
  });
  test('surface blur threshold preserves flat area', () => {
    expect(centre(surfaceBlur(scene(), 2, 10))).toBe(220);
  });
  test('seeded noise and clouds reproducible', () => {
    const a = addNoise(scene(), 40, 'gaussian', true, 7);
    const b = addNoise(scene(), 40, 'gaussian', true, 7);
    expect(diffStats(a, b).changedPixels).toBe(0);
    const c1 = cloudsFilter(scene(), [0, 0, 0], [255, 255, 255], 5);
    const c2 = cloudsFilter(scene(), [0, 0, 0], [255, 255, 255], 5);
    expect(diffStats(c1, c2).changedPixels).toBe(0);
  });
  test('median removes impulse, mosaic quantises', () => {
    const img = makeImage(8, 8, 100);
    img.data[(4 * 8 + 4) * 4] = 255;
    expect(medianFilter(img, 1).data[(4 * 8 + 4) * 4]).toBe(100);
    expect(diffStats(scene(), mosaicFilter(scene(), 8)).changedPixels).toBeGreaterThan(0);
  });
  test('solarize, high pass, morphology, offset modes', () => {
    expect(centre(solarizeFilter(scene(), 128))).toBe(35);
    expect(centre(highPass(scene(), 2))).toBeGreaterThanOrEqual(100);
    expect(centre(maximumFilter(scene(), 2))).toBeGreaterThanOrEqual(220);
    expect(centre(minimumFilter(scene(), 2))).toBeLessThanOrEqual(220);
    expect(offsetFilter(scene(), 4, 0, 'transparent').data[3]).toBe(0);
    expect(diffStats(scene(), offsetFilter(scene(), 4, 0, 'wrap')).changedPixels).toBeGreaterThan(
      0,
    );
  });
  test('custom convolution identity, unsharp threshold', () => {
    const identity = convolve(scene(), [
      [0, 0, 0],
      [0, 1, 0],
      [0, 0, 0],
    ]);
    expect(diffStats(scene(), identity).changedPixels).toBe(0);
    expect(diffStats(scene(), unsharpMask(scene(), 100, 2, 255)).changedPixels).toBe(0);
  });
  test('smart stack ops and fade mix', () => {
    const entry = {
      id: 'a',
      filterId: 'gaussian-blur',
      enabled: true,
      blendMode: 'normal' as const,
      opacity: 0.5,
      maskDensity: 1,
      maskFeather: 0,
      params: { radius: 3 },
    };
    const added = smartFilterStackOps([entry]).add({ ...entry, id: 'b' });
    expect(smartFilterStackOps(added).move('b', -1)[0]?.id).toBe('b');
    expect(smartFilterStackOps(added).toggle('a')[0]?.enabled).toBe(false);
    const faded = mixFiltered(scene(), gaussianBlur(scene(), 3), 'normal', 0.5);
    const full = mixFiltered(scene(), gaussianBlur(scene(), 3), 'normal', 1);
    expect(diffStats(scene(), faded).meanDelta).toBeLessThan(diffStats(scene(), full).meanDelta);
  });
  test('availability matrix', () => {
    expect(filterAvailability('rgb', 8).available).toBe(true);
    expect(filterAvailability('bitmap', 8).available).toBe(false);
    expect(filterAvailability('cmyk', 8).reasons.render).toBeTruthy();
  });
});

describe('server probes', () => {
  test('all 12 probes pass', () => {
    const verified = verifyFilters();
    expect(verified.passed).toBe(verified.total);
    expect(filtersProbe('blur-family').pass).toBe(true);
    expect(() => filtersProbe('nope')).toThrow();
  });
});
