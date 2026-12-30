import { describe, expect, test } from 'bun:test';
import { constrainSnapAngle } from '@dockflow/plugin-vector/functions/illustrator/constrain-snap-angle';
import { convertUnit } from '@dockflow/plugin-vector/functions/illustrator/convert-unit';
import { defaultVectorPreferences } from '@dockflow/plugin-vector/functions/illustrator/default-vector-preferences';
import { exportPreferences } from '@dockflow/plugin-vector/functions/illustrator/export-preferences';
import { historyCap } from '@dockflow/plugin-vector/functions/illustrator/history-cap';
import { importPreferences } from '@dockflow/plugin-vector/functions/illustrator/import-preferences';
import { isGreeked } from '@dockflow/plugin-vector/functions/illustrator/is-greeked';
import { normalizePreferencesStrict } from '@dockflow/plugin-vector/functions/illustrator/normalize-preferences-strict';
import { nudgeDistance } from '@dockflow/plugin-vector/functions/illustrator/nudge-distance';
import { preferenceDiff } from '@dockflow/plugin-vector/functions/illustrator/preference-diff';
import { preferenceFieldCount } from '@dockflow/plugin-vector/functions/illustrator/preference-field-count';
import {
  isGreekedAtScale,
  PREFERENCE_CATALOGUE,
  vectorRulerUnit,
<<<<<<< HEAD
  vectorTypePreferences,
=======
>>>>>>> origin/agent/fix-final-devtools
} from '@dockflow/plugin-vector/functions/illustrator/preferences';
import { resetPreferences } from '@dockflow/plugin-vector/functions/illustrator/reset-preferences';
import { richBlack } from '@dockflow/plugin-vector/functions/illustrator/rich-black';
import { scratchQuotaCheck } from '@dockflow/plugin-vector/functions/illustrator/scratch-quota-check';
import { searchPreferences } from '@dockflow/plugin-vector/functions/illustrator/search-preferences';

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

  test('ruler unit: stock preference keeps document unit, non-default wins', () => {
    const stock = defaultVectorPreferences();
    expect(vectorRulerUnit(stock, 'pt')).toBe('pt');
    expect(vectorRulerUnit(stock, 'mm')).toBe('mm');
    expect(vectorRulerUnit(stock, 'in')).toBe('in');
    for (const unit of ['mm', 'cm', 'in', 'px'] as const) {
      const prefs = normalizePreferencesStrict({ units: { general: unit } });
      expect(vectorRulerUnit(prefs, 'pt')).toBe(unit);
      expect(vectorRulerUnit(prefs, 'mm')).toBe(unit);
    }
  });
});

describe('vector Type preferences wired (row 42 fourth slice)', () => {
  test('stock increments and preview size are the catalogue defaults', () => {
    expect(vectorTypePreferences(defaultVectorPreferences())).toEqual({
      sizeStep: 1,
      leadingStep: 2,
      baselineShiftStep: 2,
      trackingStep: 20,
      fontPreviewPx: 24,
      greekingBelowPt: 6,
    });
  });

  test('custom increments drive the Character steppers and preview', () => {
    const prefs = normalizePreferencesStrict({
      type: {
        sizeIncrement: 0.5,
        leadingIncrement: 3,
        baselineShiftIncrement: 0.25,
        trackingIncrement: 5,
        fontPreviewSize: 36,
        greekingBelow: 8,
      },
    });
    expect(vectorTypePreferences(prefs)).toEqual({
      sizeStep: 0.5,
      leadingStep: 3,
      baselineShiftStep: 0.25,
      trackingStep: 5,
      fontPreviewPx: 36,
      greekingBelowPt: 8,
    });
  });

  test('junk increments fall back, oversize values clamp to catalogue ranges', () => {
    const prefs = defaultVectorPreferences();
    prefs.type.sizeIncrement = 0;
    prefs.type.leadingIncrement = Number.NaN;
    prefs.type.baselineShiftIncrement = -4;
    prefs.type.trackingIncrement = 5000;
    prefs.type.fontPreviewSize = 500;
    prefs.type.greekingBelow = -1;
    expect(vectorTypePreferences(prefs)).toEqual({
      sizeStep: 1,
      leadingStep: 2,
      baselineShiftStep: 2,
      trackingStep: 1000,
      fontPreviewPx: 72,
      greekingBelowPt: 0,
    });
  });

  test('greeking follows on-screen size, and 0 disables it', () => {
    const prefs = defaultVectorPreferences();
    expect(isGreekedAtScale(prefs, 12, 1)).toBe(false);
    expect(isGreekedAtScale(prefs, 12, 0.4)).toBe(true);
    expect(isGreekedAtScale(prefs, 5, 2)).toBe(false);
    expect(isGreekedAtScale(prefs, 12, 0)).toBe(false);
    const off = normalizePreferencesStrict({ type: { greekingBelow: 0 } });
    expect(isGreekedAtScale(off, 4, 0.25)).toBe(false);
  });
});
