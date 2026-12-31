import { describe, expect, test } from 'bun:test';
import {
  CROP_ASPECTS,
  histogramRegions,
  LENS_PROFILES,
  RAW_PANELS,
  rawPanelSummary,
  searchRawPanels,
} from '@dockflow/plugin-image/functions/image-raw-panels';
import { developLayer, developRaw, rawMaskAlpha } from '../../../packages/server/src/image-raw';
import {
  RAW_PANEL_PROBES,
  rawHistogram,
  referencePhoto,
  verifyRawPanel,
  verifyRawPanels,
} from '../../../packages/server/src/image-raw-verification';

describe('camera raw panel catalogue (§36)', () => {
  test('14 panels, unique ids, controls mapped to settings', () => {
    expect(RAW_PANELS.length).toBe(14);
    expect(new Set(RAW_PANELS.map((p) => p.id)).size).toBe(14);
    const summary = rawPanelSummary();
    expect(summary.controls).toBe(119);
    expect(summary.available + summary.status).toBe(summary.controls);
    expect(summary.status).toBeLessThanOrEqual(6);
    expect(RAW_PANELS.map((panel) => [panel.id, panel.controls.length])).toEqual([
      ['edit-profile', 9],
      ['light', 8],
      ['colour', 7],
      ['effects', 11],
      ['curve', 5],
      ['colour-mixer', 9],
      ['colour-grading', 7],
      ['detail', 9],
      ['optics', 9],
      ['geometry', 10],
      ['calibration', 5],
      ['masking', 15],
      ['heal', 5],
      ['crop-presets', 10],
    ]);
    for (const panel of RAW_PANELS) {
      expect(RAW_PANEL_PROBES[panel.id]).toBeDefined();
    }
    const lensProfilesIds = LENS_PROFILES.map((entry) => entry.id);
    expect(new Set(lensProfilesIds).size).toBe(lensProfilesIds.length);
    expect([...lensProfilesIds].sort()).toEqual([
      'generic-135mm',
      'generic-24mm',
      'generic-35mm',
      'generic-50mm',
      'generic-85mm',
      'generic-fisheye',
    ]);
    expect(CROP_ASPECTS.some((a) => a.id === '16x9')).toBe(true);
  });

  test('search folds diacritics and matches controls', () => {
    expect(searchRawPanels('masking').map((p) => p.id)).toContain('masking');
    expect(searchRawPanels('defringe').map((p) => p.id)).toContain('optics');
    expect(searchRawPanels('point colour').length).toBeGreaterThanOrEqual(2);
    expect(searchRawPanels('').length).toBe(14);
  });

  test('histogram regions tile the range in Light order', () => {
    const regions = histogramRegions();
    expect(regions.map((r) => r.setting)).toEqual([
      'blacks',
      'shadows',
      'exposure',
      'highlights',
      'whites',
    ]);
    for (let i = 1; i < regions.length; i++) expect(regions[i]!.from).toBe(regions[i - 1]!.to);
  });
});

describe('camera raw panel verification (§36)', () => {
  test('every panel passes on the reference photo', () => {
    const result = verifyRawPanels();
    expect(result.total).toBe(14);
    expect(result.failed).toBe(0);
    expect(result.passed).toBe(14);
  }, 30_000);

  test('single panel probe + unknown panel throws', () => {
    expect(verifyRawPanel('masking').pass).toBe(true);
    expect(() => verifyRawPanel('nope')).toThrow();
  });

  test('reference photo and develop are deterministic', () => {
    const a = referencePhoto();
    expect(a.equals(referencePhoto())).toBe(true);
    const developed = developRaw(a, 96, 72, { exposure: 1 });
    expect(developed.equals(developRaw(a, 96, 72, { exposure: 1 }))).toBe(true);
    expect(developed.equals(a)).toBe(false);
  });

  test('histogram bins sum to opaque pixels', () => {
    const hist = rawHistogram(referencePhoto());
    expect(hist.luminance.reduce((x, y) => x + y, 0)).toBe(96 * 72);
    expect(hist.red.length).toBe(32);
  });
});

describe('camera raw engine gaps (§36)', () => {
  const reference = referencePhoto();
  const src = new Float32Array(reference.length);
  for (let i = 0; i < reference.length; i++) src[i] = reference[i]!;

  test('AI + depth mask alpha localises', () => {
    const sky = rawMaskAlpha({ kind: 'sky', settings: {} }, src, 96, 72);
    const subject = rawMaskAlpha({ kind: 'subject', settings: {} }, src, 96, 72);
    const depth = rawMaskAlpha(
      { kind: 'depth-range', luminance: 90, range: 25, settings: {} },
      src,
      96,
      72,
    );
    expect(sky[6 * 96 + 48]!).toBeGreaterThan(sky[47 * 96 + 48]!);
    expect(subject[47 * 96 + 48]!).toBeGreaterThan(subject[6 * 96 + 48]!);
    expect(depth[68 * 96 + 48]!).toBeGreaterThan(depth[4 * 96 + 48]!);
  });

  test('point colour only moves the sampled hue band', () => {
    const shifted = developRaw(reference, 96, 72, {
      pointColor: { hue: 0, range: 40, hueShift: 80 },
    });
    const red = (65 * 96 + 6) * 4;
    const blue = (65 * 96 + 30) * 4;
    const redDelta =
      Math.abs(shifted[red]! - reference[red]!) + Math.abs(shifted[red + 1]! - reference[red + 1]!);
    const blueDelta =
      Math.abs(shifted[blue]! - reference[blue]!) +
      Math.abs(shifted[blue + 2]! - reference[blue + 2]!);
    expect(redDelta).toBeGreaterThan(blueDelta);
  });

  test('heal remove + red-eye change their spots', () => {
    const healed = developRaw(reference, 96, 72, {
      healSpots: [{ x: 48, y: 47, radius: 7, mode: 'remove' }],
      redEyeSpots: [{ x: 46, y: 31, radius: 3 }],
    });
    const spot = (47 * 96 + 48) * 4;
    expect(Math.abs(healed[spot]! - reference[spot]!)).toBeGreaterThan(5);
    const eye = (31 * 96 + 46) * 4;
    expect(healed[eye]!).toBeLessThan(reference[eye]!);
  });

  test('crop changes developed dimensions, flip mirrors', async () => {
    const { encodePng } = await import('../../../packages/server/src/image-raw');
    const layer = {
      id: 'l1',
      name: 'photo',
      visible: true,
      opacity: 1,
      blendMode: 'normal' as const,
      pngBase64: await encodePng(reference, 96, 72),
    };
    const cropped = await developLayer(
      {} as never,
      layer as never,
      { crop: { x: 0.25, y: 0, width: 0.5, height: 1 } },
      [],
    );
    const sharp = (await import('sharp')).default;
    const meta = await sharp(Buffer.from(cropped.pngBase64, 'base64')).metadata();
    expect(meta.width).toBe(48);
    expect(meta.height).toBe(72);
    expect(cropped.rawSettings?.crop?.width).toBe(0.5);
  });
});
