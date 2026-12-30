import { describe, expect, test } from 'bun:test';
import {
  FILTER_CATALOGUE,
  FILTER_GROUPS,
  filterCatalogueSummary,
  searchFilters,
} from '@dockflow/plugin-image/functions/image-filter-catalogue';
import { GALLERY_FILTER_IDS } from '../../../packages/server/src/image-filter-gallery';
import {
  referenceImage,
  verifyFilter,
  verifyFilters,
} from '../../../packages/server/src/image-filter-verification';
import { applyFilterRaw } from '../../../packages/server/src/image-filters';

describe('image filter catalogue (§35)', () => {
  test('115 filters in 14 groups, unique ids, defaults on every entry', () => {
    expect(FILTER_CATALOGUE.length).toBe(115);
    expect(FILTER_GROUPS.length).toBe(14);
    expect(new Set(FILTER_CATALOGUE.map((f) => f.id)).size).toBe(115);
    for (const f of FILTER_CATALOGUE) {
      expect(f.label.length).toBeGreaterThan(0);
      expect(f.defaults).toBeDefined();
    }
    const summary = filterCatalogueSummary();
    expect(summary.total).toBe(115);
    expect(summary.groups.reduce((n, g) => n + g.count, 0)).toBe(115);
  });

  test('68 gallery filters, all in the catalogue', () => {
    expect(GALLERY_FILTER_IDS.length).toBe(68);
    const ids = new Set(FILTER_CATALOGUE.map((f) => f.id));
    for (const id of GALLERY_FILTER_IDS) expect(ids.has(id)).toBe(true);
  });

  test('search by label, id and group', () => {
    expect(searchFilters('oil').map((f) => f.id)).toEqual(['oil-paint']);
    expect(searchFilters('blur').map((f) => f.id)).toEqual([
      'average',
      'blur',
      'blur-more',
      'box-blur',
      'gaussian-blur',
      'lens-blur',
      'motion-blur',
      'radial-blur',
      'shape-blur',
      'smart-blur',
      'surface-blur',
      'field-blur',
      'iris-blur',
      'tilt-shift',
      'path-blur',
      'spin-blur',
    ]);
    expect(searchFilters('sketch').length).toBe(14);
    expect(searchFilters('').length).toBe(115);
    expect(searchFilters('nonexistent-filter').length).toBe(0);
  });

  test('reference image is deterministic and opaque', () => {
    const a = referenceImage();
    const b = referenceImage();
    expect(a.data.equals(b.data)).toBe(true);
    expect(a.width).toBe(96);
    expect(a.height).toBe(72);
    for (let i = 3; i < a.data.length; i += 4) expect(a.data[i]).toBe(255);
  });

  test('every filter passes destructive + smart + masked verification', () => {
    const result = verifyFilters();
    expect(result.total).toBe(115);
    expect(result.failed).toBe(0);
    expect(result.passed).toBe(115);
    for (const group of result.groups)
      for (const r of group.results) {
        expect(r.changedShare).toBeGreaterThan(0.005);
        expect(r.deterministic).toBe(true);
        expect(r.smartAttenuates).toBe(true);
        expect(r.maskRespected).toBe(true);
        expect(r.alphaPreserved).toBe(true);
      }
  }, 60_000);

  test('single-filter probe and unknown filter', () => {
    const probe = verifyFilter('stained-glass');
    expect(probe.pass).toBe(true);
    expect(probe.group).toBe('Texture');
    expect(() => verifyFilter('not-a-filter')).toThrow();
  });

  test('gallery filters are seeded-deterministic and seed-sensitive', () => {
    const { data, width, height } = referenceImage();
    const a = applyFilterRaw(Buffer.from(data), width, height, 'grain', { amount: 0.8, seed: 3 });
    const b = applyFilterRaw(Buffer.from(data), width, height, 'grain', { amount: 0.8, seed: 3 });
    const c = applyFilterRaw(Buffer.from(data), width, height, 'grain', { amount: 0.8, seed: 4 });
    expect(a.equals(b)).toBe(true);
    expect(a.equals(c)).toBe(false);
  });

  test('no two artistic/sketch/texture filters produce identical output', () => {
    const { data, width, height } = referenceImage();
    const seen = new Map<string, string>();
    for (const f of FILTER_CATALOGUE.filter((e) =>
      ['Artistic', 'Brush Strokes', 'Sketch', 'Texture'].includes(e.group),
    )) {
      const out = applyFilterRaw(Buffer.from(data), width, height, f.id as never, f.defaults);
      const key = out.toString('base64');
      expect(seen.has(key)).toBe(false);
      seen.set(key, f.id);
    }
    expect(seen.size).toBe(43);
  }, 60_000);
});
