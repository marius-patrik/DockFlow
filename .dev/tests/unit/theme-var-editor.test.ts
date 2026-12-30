import { describe, expect, test } from 'bun:test';
import path from 'node:path';
import { THEME_VARIABLES } from '../../../packages/client/src/lib/theme-registry';
import { classifyThemeVar } from '../../../packages/client/src/lib/theme-var-editor/classify-theme-var';
import { createDefaultShadowLayer } from '../../../packages/client/src/lib/theme-var-editor/create-default-shadow-layer';
import { parseEasing } from '../../../packages/client/src/lib/theme-var-editor/parse-easing';
import { parseFilter } from '../../../packages/client/src/lib/theme-var-editor/parse-filter';
import { parseFontFeatures } from '../../../packages/client/src/lib/theme-var-editor/parse-font-features';
import { parseFontStack } from '../../../packages/client/src/lib/theme-var-editor/parse-font-stack';
import { parseLengthExpression } from '../../../packages/client/src/lib/theme-var-editor/parse-length-expression';
import { parseShadow } from '../../../packages/client/src/lib/theme-var-editor/parse-shadow';
import { referencedBy } from '../../../packages/client/src/lib/theme-var-editor/referenced-by';
import { serializeEasing } from '../../../packages/client/src/lib/theme-var-editor/serialize-easing';
import { serializeFilter } from '../../../packages/client/src/lib/theme-var-editor/serialize-filter';
import { serializeFontFeatures } from '../../../packages/client/src/lib/theme-var-editor/serialize-font-features';
import { serializeFontStack } from '../../../packages/client/src/lib/theme-var-editor/serialize-font-stack';
import { serializeLengthExpression } from '../../../packages/client/src/lib/theme-var-editor/serialize-length-expression';
import { serializeShadow } from '../../../packages/client/src/lib/theme-var-editor/serialize-shadow';
import { THEME_VAR_USAGE } from '../../../packages/client/src/lib/theme-var-usage-data';
import { THEME_VARIABLES } from '../../../packages/lib/src/theme-registry';
import { buildThemeVarUsage } from '../../scripts/build-theme-var-usage';

describe('classifyThemeVar', () => {
  test('every text/font/shadow var gets a structured kind', () => {
    for (const variable of THEME_VARIABLES) {
      const { kind } = classifyThemeVar(variable);
      if (variable.type === 'shadow') expect(kind).toBe('shadow');
      if (variable.type === 'font') expect(kind).toBe('font-stack');
      if (variable.type === 'text') expect(kind).not.toBe('free-text');
    }
  });

  test('keyword suffixes classify as enum with options', () => {
    const byName = new Map(THEME_VARIABLES.map((variable) => [variable.name, variable]));
    for (const name of [
      '--sidebar-header-transform',
      '--border-style',
      '--titlebar-align',
      '--sidebar-header-icon-display',
      '--button-font-weight',
    ]) {
      const variable = byName.get(name);
      expect(variable).toBeDefined();
      if (!variable) continue;
      const classification = classifyThemeVar(variable);
      expect(classification.kind).toBe('enum');
      expect(classification.options?.length).toBeGreaterThan(1);
    }
    const easing = byName.get('--motion-ease-standard');
    if (easing) expect(classifyThemeVar(easing).kind).toBe('easing');
    const features = byName.get('--font-feature-settings');
    if (features) expect(classifyThemeVar(features).kind).toBe('font-features');
  });
});

describe('shadow parse/serialise', () => {
  test('registry shadow defaults round-trip or stay reference/none', () => {
    for (const variable of THEME_VARIABLES) {
      if (classifyThemeVar(variable).kind !== 'shadow') continue;
      for (const value of [variable.dark, variable.light]) {
        const layers = parseShadow(value);
        if (layers) expect(serializeShadow(layers)).toBe(value);
        else expect(value === 'none' || value.startsWith('var(')).toBe(true);
      }
    }
  });

  test('multi-layer, inset, spread and colour functions', () => {
    const value = 'inset 0 1px 0 oklch(1 0 0 / 10%), 0 4px 12px 2px rgb(0 0 0 / 40%)';
    const layers = parseShadow(value);
    expect(layers).toHaveLength(2);
    expect(layers![0]!.inset).toBe(true);
    expect(layers![1]!.spread).toBe(2);
    if (layers) expect(serializeShadow(layers)).toBe(value);
    expect(serializeShadow([])).toBe('none');
    expect(parseShadow('none')).toBeNull();
    expect(parseShadow('var(--shadow-lg)')).toBeNull();
    expect(parseShadow('banana')).toBeNull();
    expect(serializeShadow([createDefaultShadowLayer(4, 12, 40)])).toBe(
      '0 4px 12px oklch(0 0 0 / 40%)',
    );
  });
});

describe('font stack parse/serialise', () => {
  test('registry font defaults round-trip or stay reference', () => {
    for (const variable of THEME_VARIABLES) {
      if (variable.type !== 'font') continue;
      const families = parseFontStack(variable.dark);
      if (families) expect(serializeFontStack(families)).toBe(variable.dark);
      else expect(variable.dark.startsWith('var(')).toBe(true);
    }
  });

  test('multi-word families get quoted, generics do not', () => {
    expect(serializeFontStack(['Segoe UI', 'sans-serif'])).toBe('"Segoe UI", sans-serif');
    expect(parseFontStack('Inter, "Segoe UI", sans-serif')).toEqual([
      'Inter',
      '"Segoe UI"',
      'sans-serif',
    ]);
  });
});

describe('easing / filter / font features', () => {
  test('registry easing defaults round-trip', () => {
    for (const variable of THEME_VARIABLES) {
      if (classifyThemeVar(variable).kind !== 'easing') continue;
      const curve = parseEasing(variable.dark);
      if (curve) expect(serializeEasing(curve)).toBe(variable.dark);
      else expect(variable.dark.startsWith('var(')).toBe(true);
    }
    expect(parseEasing('ease-out')).toEqual({ x1: 0, y1: 0, x2: 0.58, y2: 1 });
  });

  test('filter values round-trip', () => {
    expect(parseFilter('brightness(1.1)')).toEqual({ fn: 'brightness', amount: 1.1, unit: '' });
    const parsed = parseFilter('blur(4px)');
    if (parsed) expect(serializeFilter(parsed)).toBe('blur(4px)');
    expect(parseFilter('none')).toBeNull();
    expect(parseFilter('brightness(1) contrast(1)')).toBeNull();
  });

  test('font features round-trip with explicit off', () => {
    expect(parseFontFeatures('normal')).toEqual({});
    expect(serializeFontFeatures({})).toBe('normal');
    const parsed = parseFontFeatures('"tnum" 1, "liga" 0');
    expect(parsed).toEqual({ tnum: true, liga: false });
    if (parsed) expect(serializeFontFeatures(parsed)).toBe('"liga" 0, "tnum" 1');
    expect(parseFontFeatures('var(--x)')).toBeNull();
  });
});

describe('length expressions', () => {
  test('registry text defaults classified length-expression round-trip', () => {
    for (const variable of THEME_VARIABLES) {
      if (classifyThemeVar(variable).kind !== 'length-expression') continue;
      for (const value of [variable.dark, variable.light]) {
        expect(serializeLengthExpression(parseLengthExpression(value))).toBe(value);
      }
    }
  });

  test('shapes parse distinctly', () => {
    expect(parseLengthExpression('0.5rem')).toEqual({
      kind: 'number-unit',
      amount: 0.5,
      unit: 'rem',
    });
    expect(parseLengthExpression('var(--radius-md)')).toEqual({ kind: 'var', name: '--radius-md' });
    expect(parseLengthExpression('var(--dialog-radius, 0.75rem)')).toEqual({
      kind: 'var',
      name: '--dialog-radius',
      fallback: '0.75rem',
    });
    expect(parseLengthExpression('calc(var(--shell-spacing) * 1.5)')).toEqual({
      kind: 'calc-var-multiplier',
      name: '--shell-spacing',
      multiplier: 1.5,
    });
    expect(parseLengthExpression('none')).toEqual({ kind: 'keyword', keyword: 'none' });
    expect(parseLengthExpression('min(10px, 2vw)').kind).toBe('raw');
  });
});

describe('where used', () => {
  test('referencedBy finds registry chaining', () => {
    const followers = referencedBy(THEME_VARIABLES, '--shadow-lg');
    expect(followers).toContain('--dock-shadow');
    expect(followers).toContain('--dialog-shadow');
    expect(
      referencedBy(THEME_VARIABLES, '--background').filter((v) => v === '--background'),
    ).toEqual([]);
  });

  test('generated usage index is current (bun .dev/scripts/theme-var-usage.ts)', () => {
    const root = path.resolve(import.meta.dir, '../../..');
    expect(buildThemeVarUsage(root)).toEqual(THEME_VAR_USAGE);
  });
});
