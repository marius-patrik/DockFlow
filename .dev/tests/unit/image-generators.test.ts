import { describe, expect, test } from 'bun:test';
import {
  applyGeneratorHooks,
  assetRelativePath,
  DEFAULT_EXPORT_SETTINGS,
  defaultAssetsFolder,
  diffExportSettings,
  exportFileName,
  generatorSummary,
  normalizeExportSettings,
  normalizeGeneratorHook,
  parseLayerAssetName,
  planGeneratorAssets,
  sanitizeExportBase,
  searchGeneratorCases,
  staleAssets,
} from '@dockflow/plugin-image/functions/image-generators';

describe('image generators catalogue', () => {
  test('10 cases, diacritics-folded search', () => {
    expect(generatorSummary()).toEqual({ cases: 10, handled: 8, partial: 2 });
    expect(searchGeneratorCases('quick').some((item) => item.id === 'quick-export')).toBe(true);
    expect(searchGeneratorCases('').length).toBe(10);
  });
});

describe('layer-name parser', () => {
  test('plain names are not generator layers', () => {
    const parsed = parseLayerAssetName('Background copy');
    expect(parsed.isGenerator).toBe(false);
    expect(parsed.diagnostics).toEqual([]);
  });
  test('basic, scale prefix, png depth, quality, subfolder', () => {
    expect(parseLayerAssetName('hero.png').assets[0]).toMatchObject({
      baseName: 'hero',
      format: 'png',
      scale: 1,
    });
    expect(parseLayerAssetName('200% hero.jpg').assets[0]).toMatchObject({
      baseName: 'hero',
      format: 'jpeg',
      scale: 2,
    });
    expect(parseLayerAssetName('icon.png8').assets[0]?.pngDepth).toBe(8);
    expect(parseLayerAssetName('photo.jpg-80').assets[0]?.quality).toBe(80);
    const nested = parseLayerAssetName('web/icons/logo@2x.png').assets[0]!;
    expect(nested.folder).toBe('web/icons');
    expect(nested.scale).toBe(2);
    expect(assetRelativePath(nested)).toBe('web/icons/logo.png');
  });
  test('multiple assets per layer via comma syntax', () => {
    const parsed = parseLayerAssetName('hero.png, 50% hero.jpg-70, thumb.gif');
    expect(parsed.assets.map((asset) => asset.extension)).toEqual(['png', 'jpg', 'gif']);
    expect(parsed.assets[1]?.scale).toBe(0.5);
  });
  test('invalid tokens produce diagnostics, never assets', () => {
    expect(parseLayerAssetName('notes.txt').diagnostics[0]?.code).toBe('unsupported-format');
    expect(parseLayerAssetName('900% hero.png').diagnostics[0]?.code).toBe('invalid-scale');
    expect(parseLayerAssetName('hero.png-80').diagnostics[0]?.code).toBe('invalid-quality');
    expect(parseLayerAssetName('../secret.png').diagnostics[0]?.code).toBe('path-escape');
    expect(parseLayerAssetName('/abs/hero.png').diagnostics[0]?.code).toBe('path-escape');
  });
});

describe('asset planner', () => {
  test('dedupe, collisions, hidden layers, stale report', () => {
    const plan = planGeneratorAssets([
      { id: 'a', name: 'hero.png, hero.png' },
      { id: 'b', name: 'Hero.PNG' },
      { id: 'c', name: 'hidden.png', visible: false },
      { id: 'd', name: 'plain layer' },
    ]);
    expect(plan.generatorLayers).toBe(2);
    expect(plan.assets.length).toBe(2);
    expect(plan.diagnostics.map((item) => item.code).sort()).toEqual(['collision', 'duplicate']);
    expect(plan.assets.every((asset) => asset.conflictWith)).toBe(true);
    const withHidden = planGeneratorAssets([{ id: 'c', name: 'hidden.png', visible: false }], {
      includeHidden: true,
    });
    expect(withHidden.assets.length).toBe(1);
    expect(staleAssets(['hero.png', 'old.jpg'], ['Hero.png'])).toEqual(['old.jpg']);
  });
  test('default folder and sanitising keep diacritics', () => {
    expect(defaultAssetsFolder('Žluťoučký kůň')).toBe('Žluťoučký kůň-assets');
    expect(sanitizeExportBase('a/b:c')).toBe('a-b-c');
  });
});

describe('export settings', () => {
  test('normalisation clamps and junk-tolerates', () => {
    const settings = normalizeExportSettings({
      format: 'jpeg',
      scale: 99,
      quality: 0,
      matte: 'red',
      suffix: '@2x',
    });
    expect(settings.scale).toBe(8);
    expect(settings.quality).toBe(1);
    expect(settings.matte).toBe('#ffffff');
    expect(exportFileName('hero', settings)).toBe('hero@2x.jpg');
    expect(normalizeExportSettings(undefined)).toEqual(DEFAULT_EXPORT_SETTINGS);
  });
  test('settings diff names changed keys only', () => {
    const after = normalizeExportSettings({ ...DEFAULT_EXPORT_SETTINGS, quality: 80 });
    expect(diffExportSettings(DEFAULT_EXPORT_SETTINGS, after)).toEqual(['quality']);
  });
});

describe('pipeline hooks', () => {
  test('validation drops junk, hooks adjust or skip', () => {
    expect(normalizeGeneratorHook({ id: 'x', stage: 'nope', action: 'set-quality' })).toBeNull();
    const hooks = [
      normalizeGeneratorHook({
        id: 'q',
        stage: 'before-encode',
        action: 'set-quality',
        value: '70',
      })!,
      normalizeGeneratorHook({
        id: 's',
        stage: 'before-encode',
        action: 'skip-format',
        value: 'gif',
      })!,
    ];
    expect(applyGeneratorHooks(DEFAULT_EXPORT_SETTINGS, hooks)?.quality).toBe(70);
    expect(applyGeneratorHooks(normalizeExportSettings({ format: 'gif' }), hooks)).toBeNull();
  });
});
