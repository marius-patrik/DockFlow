import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  constrainSnapAngle,
  convertUnit,
  exportPreferences,
  historyCap,
  importPreferences,
  isGreeked,
  normalizePreferencesStrict,
  nudgeDistance,
  PREFERENCE_CATALOGUE,
  preferenceDiff,
  preferenceFieldCount,
  resetPreferences,
  richBlack,
  scratchQuotaCheck,
  searchPreferences,
  vectorAnchorDisplay,
} from '../../../plugins/vector/functions/illustrator/preferences';
import { defaultVectorPreferences } from '../../../plugins/vector/functions/illustrator/workspace';
describe('vector preferences (§23 slice 29)', () => {
  test('catalogue covers every schema field exactly once', () => {
    const defaults = defaultVectorPreferences() as unknown as Record<
      string,
      Record<string, unknown>
    >;
    const schemaCount = Object.values(defaults).reduce(
      (n, fields) => n + Object.keys(fields).length,
      0,
    );
    expect(preferenceFieldCount()).toBe(schemaCount);
    expect(schemaCount).toBeGreaterThanOrEqual(69);
    const ids = PREFERENCE_CATALOGUE.flatMap((s) => s.fields.map((f) => `${s.id}.${f.key}`));
    expect(new Set(ids).size).toBe(ids.length);
    for (const section of PREFERENCE_CATALOGUE) {
      for (const field of section.fields) {
        expect(field.label.length).toBeGreaterThan(0);
        if (field.kind === 'select') expect(field.options?.length).toBeGreaterThan(1);
        if (field.kind === 'number') expect(field.max).toBeGreaterThan(field.min ?? 0);
      }
    }
  });

  test('strict normalize drops junk, clamps ranges, validates selects/colours', () => {
    const prefs = normalizePreferencesStrict({
      general: { keyboardIncrement: 9999, toolTips: 'yes', bogus: 1 },
      units: { general: 'furlongs' },
      guidesGrid: { guideColor: 'red', subdivisions: 0 },
      scratch: { pluginsFolder: 'x'.repeat(500) },
      nope: { a: 1 },
    });
    expect(prefs.general.keyboardIncrement).toBe(100);
    expect(prefs.general.toolTips).toBe(true);
    expect('bogus' in prefs.general).toBe(false);
    expect(prefs.units.general).toBe('pt');
    expect(prefs.guidesGrid.guideColor).toBe('#4dabf7');
    expect(prefs.guidesGrid.subdivisions).toBe(1);
    expect(prefs.scratch.pluginsFolder.length).toBe(200);
    expect(normalizePreferencesStrict(null)).toEqual(defaultVectorPreferences());
    expect(normalizePreferencesStrict('junk')).toEqual(defaultVectorPreferences());
  });

  test('diff, reset section/all, export/import round-trip', () => {
    const changed = normalizePreferencesStrict({
      general: { keyboardIncrement: 2 },
      units: { general: 'mm' },
    });
    const diff = preferenceDiff(changed);
    expect(diff.map((d) => `${d.section}.${d.key}`)).toEqual([
      'general.keyboardIncrement',
      'units.general',
    ]);
    expect(preferenceDiff(defaultVectorPreferences())).toEqual([]);
    const resetOne = resetPreferences(changed, 'units');
    expect(resetOne.units.general).toBe('pt');
    expect(resetOne.general.keyboardIncrement).toBe(2);
    expect(resetPreferences(changed)).toEqual(defaultVectorPreferences());
    expect(resetPreferences(changed, 'nope')).toEqual(changed);
    expect(importPreferences(exportPreferences(changed))).toEqual(changed);
    expect(importPreferences('{"general":{"constrainAngle":15}}').general.constrainAngle).toBe(15);
  });

  test('search folds diacritics and matches labels/keywords', () => {
    expect(searchPreferences('').length).toBe(preferenceFieldCount());
    expect(searchPreferences('smart guide').map((f) => f.key)).toEqual([
      'guideColor',
      'guideStyle',
      'gridlineEvery',
      'subdivisions',
      'gridsInBack',
      'smartGuides',
      'smartGuideLabels',
      'constructionGuides',
      'objectHighlighting',
      'spacingGuides',
      'smartGuideColor',
      'transformToolGuides',
      'anchorPathLabels',
      'measurementLabels',
      'glyphGuides',
    ]);
    expect(searchPreferences('keyboard').map((f) => f.key)).toContain('keyboardIncrement');
    expect(searchPreferences('zzzz')).toEqual([]);
  });

  test('derived behaviour: nudge, constrain, greeking, history, black, units, quota', () => {
    const prefs = normalizePreferencesStrict({
      general: { keyboardIncrement: 2, constrainAngle: 15 },
      appearanceOfBlack: { display: 'rich', export: 'accurate' },
    });
    expect(nudgeDistance(prefs, false)).toBe(2);
    expect(nudgeDistance(prefs, true)).toBe(20);
    expect(constrainSnapAngle(prefs, 22)).toBe(15);
    expect(constrainSnapAngle(prefs, 23)).toBe(30);
    expect(constrainSnapAngle(defaultVectorPreferences(), 22)).toBe(22);
    expect(isGreeked(prefs, 5)).toBe(true);
    expect(isGreeked(prefs, 12)).toBe(false);
    expect(historyCap(prefs)).toBe(100);
    expect(richBlack(prefs, 'display')).toEqual({ c: 60, m: 40, y: 40, k: 100 });
    expect(richBlack(prefs, 'export')).toEqual({ c: 0, m: 0, y: 0, k: 100 });
    expect(convertUnit(1, 'in', 'pt')).toBe(72);
    expect(convertUnit(25.4, 'mm', 'in')).toBeCloseTo(1);
    expect(convertUnit(4, 'q', 'mm')).toBeCloseTo(1);
    expect(convertUnit(5, 'bogus', 'pt')).toBe(5);
    expect(scratchQuotaCheck(prefs, 3000).over).toBe(true);
    expect(scratchQuotaCheck(prefs, 100).remainingMb).toBe(1948);
  });

  test('anchor display: stock reproduces hardcoded overlay, every field drives it', () => {
    expect(vectorAnchorDisplay(defaultVectorPreferences())).toEqual({
      anchorPx: 7,
      handlePx: 7,
      hoverPx: 11,
      hoverRadiusPx: 8,
      anchorStyle: 'square',
      handleStyle: 'round',
      color: 'var(--ring)',
      showHandles: true,
      highlightOnHover: true,
    });
    const custom = vectorAnchorDisplay(
      normalizePreferencesStrict({
        selectionAnchor: {
          tolerance: 12,
          anchorSize: 6,
          handleSize: 1,
          highlightOnHover: false,
          showHandles: false,
          anchorStyle: 'round',
          handleStyle: 'square',
          anchorColor: '#e03131',
        },
      }),
    );
    expect(custom).toEqual({
      anchorPx: 13,
      handlePx: 3,
      hoverPx: 17,
      hoverRadiusPx: 12,
      anchorStyle: 'round',
      handleStyle: 'square',
      color: '#e03131',
      showHandles: false,
      highlightOnHover: false,
    });
    // Junk colour / out-of-range sizes never reach the overlay.
    const junk = defaultVectorPreferences();
    junk.selectionAnchor.anchorColor = 'red';
    junk.selectionAnchor.anchorSize = 999;
    junk.selectionAnchor.tolerance = Number.NaN;
    const resolved = vectorAnchorDisplay(junk);
    expect(resolved.color).toBe('var(--ring)');
    expect(resolved.anchorPx).toBe(25);
    expect(resolved.hoverRadiusPx).toBe(8);
  });
});
