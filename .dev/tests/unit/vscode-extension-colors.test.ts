import { describe, expect, test } from 'bun:test';
import {
  buildExtensionColorRegistry,
  extensionColorAlpha,
  normalizeExtensionColor,
  parseExtensionColors,
  planExtensionColors,
  resolveExtensionColorDefault,
  resolveExtensionColors,
} from '@/lib/vscode-extension-colors';

const good = {
  id: 'myExt.errorForeground',
  description: 'Error foreground',
  defaults: { dark: '#F00', light: 'rgb(170, 0, 0)', highContrast: '#ff0000cc' },
};

describe('normalizeExtensionColor', () => {
  test('hex forms expand and lowercase, opaque alpha dropped', () => {
    expect(normalizeExtensionColor('#F00')).toBe('#ff0000');
    expect(normalizeExtensionColor('#f008')).toBe('#ff000088');
    expect(normalizeExtensionColor('#FF0000FF')).toBe('#ff0000');
    expect(normalizeExtensionColor(' #aabbcc ')).toBe('#aabbcc');
  });

  test('rgb/rgba convert, out-of-range and named colours refused', () => {
    expect(normalizeExtensionColor('rgb(170, 0, 0)')).toBe('#aa0000');
    expect(normalizeExtensionColor('rgba(255,0,0,0.5)')).toBe('#ff000080');
    expect(normalizeExtensionColor('rgba(255,0,0,1)')).toBe('#ff0000');
    expect(normalizeExtensionColor('rgb(300,0,0)')).toBeNull();
    expect(normalizeExtensionColor('red')).toBeNull();
    expect(normalizeExtensionColor('hsl(0,100%,50%)')).toBeNull();
    expect(normalizeExtensionColor(42)).toBeNull();
  });

  test('alpha reads back', () => {
    expect(extensionColorAlpha('#ff0000')).toBe(1);
    expect(extensionColorAlpha('#ff000080')).toBeCloseTo(128 / 255);
  });
});

describe('parseExtensionColors', () => {
  test('valid entry normalises defaults and owner', () => {
    const { colors, issues } = parseExtensionColors('Pub.MyExt', [good]);
    expect(issues).toEqual([]);
    expect(colors).toEqual([
      {
        id: 'myExt.errorForeground',
        description: 'Error foreground',
        defaults: {
          dark: '#ff0000',
          light: '#aa0000',
          highContrast: '#ff0000cc',
        },
        extensionId: 'pub.myext',
      },
    ]);
  });

  test('bad extension id refuses everything by name', () => {
    const { colors, issues } = parseExtensionColors('nope', [good]);
    expect(colors).toEqual([]);
    expect(issues[0]?.code).toBe('invalid-extension-id');
  });

  test('malformed entries dropped by name, valid siblings kept', () => {
    const { colors, issues } = parseExtensionColors('pub.ext', [
      good,
      { id: 'nodots', description: 'x', defaults: { dark: '#fff', light: '#000' } },
      { id: 'a.b', description: ' ', defaults: { dark: '#fff', light: '#000' } },
      { id: 'a.c', description: 'x', defaults: { dark: 'red' } },
      'junk',
      good,
    ]);
    expect(colors.map((c) => c.id)).toEqual(['myExt.errorForeground']);
    expect(issues.map((i) => i.code)).toEqual([
      'invalid-color-id',
      'missing-description',
      'invalid-default',
      'no-valid-default',
      'invalid-color-id',
      'duplicate-color-id',
    ]);
  });

  test('missing required dark/light named but colour kept', () => {
    const { colors, issues } = parseExtensionColors('pub.ext', [
      { id: 'a.b', description: 'x', defaults: { dark: '#112233' } },
    ]);
    expect(colors).toHaveLength(1);
    expect(issues.map((i) => i.code)).toEqual(['invalid-default']);
    expect(issues[0]?.message).toContain('light');
  });

  test('non-array contributes is empty, not an error', () => {
    expect(parseExtensionColors('pub.ext', undefined)).toEqual({
      colors: [],
      issues: [],
    });
  });
});

describe('buildExtensionColorRegistry', () => {
  test('first contributor owns the id, later duplicate refused', () => {
    const { colors, issues } = buildExtensionColorRegistry([
      { extensionId: 'pub.one', colors: [good] },
      {
        extensionId: 'pub.two',
        colors: [
          { ...good, defaults: { dark: '#00ff00', light: '#00aa00' } },
          {
            id: 'other.color',
            description: 'x',
            defaults: { dark: '#000', light: '#fff' },
          },
        ],
      },
    ]);
    expect(colors.map((c) => c.id)).toEqual(['myExt.errorForeground', 'other.color']);
    expect(colors[0]?.extensionId).toBe('pub.one');
    expect(issues.map((i) => i.code)).toEqual(['duplicate-color-id']);
  });
});

describe('resolution', () => {
  const registry = buildExtensionColorRegistry([{ extensionId: 'pub.ext', colors: [good] }]);

  test('kind fallback: highContrastLight falls back to light', () => {
    const color = registry.colors[0];
    if (!color) throw new Error('missing colour');
    expect(resolveExtensionColorDefault(color, 'dark')).toBe('#ff0000');
    expect(resolveExtensionColorDefault(color, 'highContrast')).toBe('#ff0000cc');
    expect(resolveExtensionColorDefault(color, 'highContrastLight')).toBe('#aa0000');
  });

  test('flat customisation wins over default, unknown/invalid named', () => {
    const { colors, issues } = resolveExtensionColors(registry, {
      kind: 'dark',
      customizations: {
        'myExt.errorForeground': '#123456',
        'workbench.unknown': '#000000',
        'also.unknown': 'red',
      },
    });
    expect(colors).toEqual([
      {
        id: 'myExt.errorForeground',
        extensionId: 'pub.ext',
        value: '#123456',
        source: 'customization',
      },
    ]);
    expect(issues.map((i) => i.code)).toEqual(['unknown-customization', 'unknown-customization']);
  });

  test('theme-scoped block wins over flat only for that theme', () => {
    const customizations = {
      'myExt.errorForeground': '#111111',
      '[My Theme]': { 'myExt.errorForeground': '#222222' },
      '[Other]': { 'myExt.errorForeground': '#333333' },
    };
    const themed = resolveExtensionColors(registry, {
      kind: 'dark',
      themeName: 'My Theme',
      customizations,
    });
    expect(themed.colors[0]).toMatchObject({
      value: '#222222',
      source: 'theme-customization',
    });
    const unthemed = resolveExtensionColors(registry, {
      kind: 'light',
      customizations,
    });
    expect(unthemed.colors[0]).toMatchObject({
      value: '#111111',
      source: 'customization',
    });
    const plain = resolveExtensionColors(registry, { kind: 'light' });
    expect(plain.colors[0]).toMatchObject({
      value: '#aa0000',
      source: 'default',
    });
  });

  test('planExtensionColors one-shot, bad kind defaults to dark', () => {
    const plan = planExtensionColors({
      extensions: [{ extensionId: 'pub.ext', colors: [good] }],
      kind: 'bogus' as never,
    });
    expect(plan.colors[0]?.value).toBe('#ff0000');
    expect(plan.registry.colors).toHaveLength(1);
    expect(plan.issues).toEqual([]);
  });
});
