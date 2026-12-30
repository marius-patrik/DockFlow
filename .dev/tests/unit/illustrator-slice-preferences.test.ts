import { describe, expect, test } from 'bun:test';
import { defaultVectorPreferences } from '@dockflow/plugin-vector/functions/illustrator/default-vector-preferences';
import type { SliceDef } from '../../../plugins/vector/functions/illustrator/model';
import { resolveVectorSliceOverlay } from '../../../plugins/vector/functions/illustrator/resolve-vector-slice-overlay';

const prefs = (slices: Partial<ReturnType<typeof defaultVectorPreferences>['slices']>) => {
  const base = defaultVectorPreferences();
  return { ...base, slices: { ...base.slices, ...slices } };
};

const slice = (id: string, overrides: Partial<SliceDef> = {}): SliceDef => ({
  id,
  name: id,
  x: 0,
  y: 0,
  width: 100,
  height: 50,
  type: 'image',
  ...overrides,
});

describe('vector Slices preferences wiring (§23)', () => {
  test('defaults draw numbered slices in the catalogue line colour', () => {
    const overlay = resolveVectorSliceOverlay(prefs({}), [slice('a'), slice('b', { x: 120 })]);
    expect(overlay.lineColor).toBe('#e03131');
    expect(overlay.items.map((item) => item.number)).toEqual([1, 2]);
    expect(overlay.items[1]).toMatchObject({ id: 'b', x: 120, width: 100, height: 50 });
  });

  test('show numbers off hides badges, custom line colour wins', () => {
    const overlay = resolveVectorSliceOverlay(prefs({ showNumbers: false, lineColor: '#1971c2' }), [
      slice('a'),
    ]);
    expect(overlay.lineColor).toBe('#1971c2');
    expect(overlay.items[0]?.number).toBeNull();
  });

  test('invalid line colour falls back to the catalogue default', () => {
    expect(resolveVectorSliceOverlay(prefs({ lineColor: 'red' }), []).lineColor).toBe('#e03131');
    expect(resolveVectorSliceOverlay(prefs({ lineColor: '#fff' }), []).lineColor).toBe('#e03131');
  });

  test('degenerate slices are skipped, survivors keep document numbering', () => {
    const overlay = resolveVectorSliceOverlay(prefs({}), [
      slice('a'),
      slice('bad-width', { width: 0 }),
      slice('bad-pos', { x: Number.NaN }),
      slice('d'),
    ]);
    expect(overlay.items.map((item) => [item.id, item.number])).toEqual([
      ['a', 1],
      ['d', 4],
    ]);
  });
});
