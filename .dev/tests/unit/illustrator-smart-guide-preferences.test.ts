import { describe, expect, test } from 'bun:test';
import { defaultVectorPreferences } from '@dockflow/plugin-vector/functions/illustrator/default-vector-preferences';
import type { SmartGuide } from '../../../plugins/vector/functions/illustrator/drawing';
import { filterVectorSmartGuides } from '../../../plugins/vector/functions/illustrator/filter-vector-smart-guides';
import type { VectorPreferences } from '../../../plugins/vector/functions/illustrator/workspace';

const guides: SmartGuide[] = [
  { orientation: 'vertical', position: 104, kind: 'edge', label: 'Rect edge' },
  { orientation: 'horizontal', position: 50, kind: 'centre', label: 'Rect centre' },
  { orientation: 'vertical', position: 100, kind: 'anchor', label: 'Rect anchor' },
  {
    orientation: 'vertical',
    position: 103,
    kind: 'intersection',
    label: 'intersection',
    point: { x: 103, y: 54 },
    from: { x: 103, y: 36 },
    to: { x: 103, y: 72 },
  },
  {
    orientation: 'horizontal',
    position: 50,
    kind: 'tangent',
    label: 'tangent',
    point: { x: 100, y: 50 },
    from: { x: 80, y: 50 },
    to: { x: 120, y: 50 },
  },
];
const hover = { x: 100, y: 50 };

function prefs(patch: Partial<VectorPreferences['guidesGrid']>): VectorPreferences {
  const base = defaultVectorPreferences();
  return { ...base, guidesGrid: { ...base.guidesGrid, ...patch } };
}

describe('vector Smart Guides preferences (§23)', () => {
  test('stock values show every guide with name and measurement labels', () => {
    const shown = filterVectorSmartGuides(defaultVectorPreferences(), 'pen', guides, hover);
    expect(shown.map((s) => s.guide.kind)).toEqual([
      'edge',
      'centre',
      'anchor',
      'intersection',
      'tangent',
    ]);
    expect(shown[0]?.label).toBe('Rect edge · 4 pt');
    expect(shown[2]?.label).toBe('Rect anchor · 0 pt');
    expect(shown[3]?.label).toBe('intersection · 5 pt');
  });

  test('master switch and transform-tool toggle gate the whole set', () => {
    expect(filterVectorSmartGuides(prefs({ smartGuides: false }), 'pen', guides, hover)).toEqual(
      [],
    );
    expect(
      filterVectorSmartGuides(
        prefs({ transformToolGuides: false }),
        'free-transform',
        guides,
        hover,
      ),
    ).toEqual([]);
    expect(
      filterVectorSmartGuides(prefs({ transformToolGuides: false }), 'pen', guides, hover),
    ).toHaveLength(5);
    expect(
      filterVectorSmartGuides(defaultVectorPreferences(), 'free-transform', guides, hover),
    ).toHaveLength(5);
  });

  test('object highlighting and construction guides gate their kinds', () => {
    expect(
      filterVectorSmartGuides(prefs({ objectHighlighting: false }), 'pen', guides, hover).map(
        (s) => s.guide.kind,
      ),
    ).toEqual(['anchor', 'intersection', 'tangent']);
    expect(
      filterVectorSmartGuides(prefs({ constructionGuides: false }), 'pen', guides, hover).map(
        (s) => s.guide.kind,
      ),
    ).toEqual(['edge', 'centre', 'anchor']);
  });

  test('label toggles compose independently', () => {
    const noLabels = filterVectorSmartGuides(
      prefs({ smartGuideLabels: false, measurementLabels: false }),
      'pen',
      guides,
      hover,
    );
    expect(noLabels.every((s) => s.label === null)).toBe(true);

    const measurementOnly = filterVectorSmartGuides(
      prefs({ smartGuideLabels: false }),
      'pen',
      guides,
      hover,
    );
    expect(measurementOnly[0]?.label).toBe('4 pt');

    const noMeasurement = filterVectorSmartGuides(
      prefs({ measurementLabels: false }),
      'pen',
      guides,
      hover,
    );
    expect(noMeasurement[0]?.label).toBe('Rect edge');

    const noPathLabels = filterVectorSmartGuides(
      prefs({ anchorPathLabels: false, measurementLabels: false }),
      'pen',
      guides,
      hover,
    );
    expect(noPathLabels.map((s) => s.label)).toEqual([
      'Rect edge',
      'Rect centre',
      null,
      null,
      null,
    ]);
  });

  test('fractional measurements round to one decimal', () => {
    const shown = filterVectorSmartGuides(defaultVectorPreferences(), 'pen', guides, {
      x: 100.26,
      y: 50,
    });
    expect(shown[0]?.label).toBe('Rect edge · 3.7 pt');
  });
});
