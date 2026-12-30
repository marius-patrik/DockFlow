import { describe, expect, test } from 'bun:test';
import { brushTextureWeight } from '../../../packages/client/src/lib/blender/brush-texture-weight';
import { builtinBrushAssets } from '../../../packages/client/src/lib/blender/builtin-brush-assets';
import { defaultBrushTexture } from '../../../packages/client/src/lib/blender/default-brush-texture';
import { normalizeBrushAssets } from '../../../packages/client/src/lib/blender/normalize-brush-assets';
import { normalizeBrushTexture } from '../../../packages/client/src/lib/blender/normalize-brush-texture';
import { defaultPaintBrush } from '../../../packages/client/src/lib/blender/paint';
import { primitiveMesh } from '../../../packages/client/src/lib/blender/primitive-mesh';
import { removeBrushAsset } from '../../../packages/client/src/lib/blender/remove-brush-asset';
import type { Vec3 } from '../../../packages/client/src/lib/blender/scene-types';
import {
  applySculptStroke,
  defaultSculptBrush,
  sculptPressureResponse,
  stabilizeStroke,
} from '../../../packages/client/src/lib/blender/sculpt';
import { uniqueBrushAssetName } from '../../../packages/client/src/lib/blender/unique-brush-asset-name';
import { upsertBrushAsset } from '../../../packages/client/src/lib/blender/upsert-brush-asset';

const dab = (co: Vec3, normal: Vec3 = [0, 1, 0], pressure = 1) => ({ co, normal, pressure });

describe('texture-masked brushes', () => {
  test('no texture and zero strength are identity', () => {
    expect(brushTextureWeight(undefined, [0, 0, 0], [0, 0, 0], [0, 1, 0], 1)).toBe(1);
    expect(
      brushTextureWeight(
        { ...defaultBrushTexture(), kind: 'checker', strength: 0 },
        [0.4, 0, 0],
        [0, 0, 0],
        [0, 1, 0],
        1,
      ),
    ).toBe(1);
  });

  test('checker alternates across the footprint and inverts', () => {
    const texture = { ...defaultBrushTexture(), kind: 'checker' as const, scale: 4 };
    const centre = brushTextureWeight(texture, [0, 0, 0], [0, 0, 0], [0, 1, 0], 1);
    const shifted = brushTextureWeight(texture, [0.5, 0, 0], [0, 0, 0], [0, 1, 0], 1);
    expect(centre).not.toBe(shifted);
    expect([centre, shifted].sort()).toEqual([0, 1]);
    const inverted = brushTextureWeight(
      { ...texture, invert: true },
      [0, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      1,
    );
    expect(inverted).toBe(1 - centre);
  });

  test('stencil outside the footprint is fully masked, tiled wraps', () => {
    const stencil = {
      ...defaultBrushTexture(),
      kind: 'stripes' as const,
      mapping: 'stencil' as const,
      scale: 1,
    };
    expect(brushTextureWeight(stencil, [2, 0, 0], [0, 0, 0], [0, 1, 0], 1)).toBe(0);
    const tiled = { ...stencil, mapping: 'tiled' as const };
    const wrapped = brushTextureWeight(tiled, [2, 0, 0], [0, 0, 0], [0, 1, 0], 1);
    expect(wrapped).toBeGreaterThanOrEqual(0);
    expect(wrapped).toBeLessThanOrEqual(1);
  });

  test('3d noise is fixed to the surface, not the dab', () => {
    const texture = {
      ...defaultBrushTexture(),
      kind: 'noise' as const,
      mapping: '3d' as const,
      scale: 3,
    };
    const a = brushTextureWeight(texture, [0.3, 0.5, -0.2], [0, 0, 0], [0, 1, 0], 1);
    const b = brushTextureWeight(texture, [0.3, 0.5, -0.2], [5, 5, 5], [1, 0, 0], 2);
    expect(a).toBe(b);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(1);
  });

  test('image texture samples bilinearly and junk is repaired', () => {
    const texture = normalizeBrushTexture({
      ...defaultBrushTexture(),
      kind: 'image',
      scale: 1,
      image: { width: 2, height: 1, data: [0, 1] },
    });
    const left = brushTextureWeight(texture, [-0.5, 0, 0], [0, 0, 0], [0, 1, 0], 1);
    const right = brushTextureWeight(texture, [0.5, 0, 0], [0, 0, 0], [0, 1, 0], 1);
    expect(left).toBeLessThan(right);
    const junk = normalizeBrushTexture({
      ...defaultBrushTexture(),
      scale: Number.NaN,
      strength: 9,
      image: { width: 9999, height: 1, data: [2] },
    });
    expect(junk.strength).toBe(1);
    expect(junk.image).toBeUndefined();
  });

  test('texture mask modulates a real stroke', () => {
    const cube = primitiveMesh('cube');
    const plain = applySculptStroke(
      cube,
      { ...defaultSculptBrush(), radius: 0.8, strength: 1, spacing: 1 },
      [dab([0, 0.5, 0])],
    );
    const masked = applySculptStroke(
      cube,
      {
        ...defaultSculptBrush(),
        radius: 0.8,
        strength: 1,
        spacing: 1,
        texture: { ...defaultBrushTexture(), kind: 'checker', scale: 2 },
      },
      [dab([0, 0.5, 0])],
    );
    const top = (mesh: typeof cube) => Math.max(...mesh.vertices.map((v) => v[1]));
    expect(top(plain)).toBeGreaterThan(top(cube));
    // Checker centre cell is masked out at this scale/phase or the
    // peak is lower than the unmasked stroke either way.
    expect(top(masked)).toBeLessThanOrEqual(top(plain));
    expect(masked.vertices).not.toEqual(plain.vertices);
  });
});

describe('brush assets', () => {
  test('builtins cover all modes and apply-shaped brushes', () => {
    const builtins = builtinBrushAssets();
    expect(new Set(builtins.map((a) => a.mode))).toEqual(new Set(['sculpt', 'vertex', 'weight']));
    for (const asset of builtins) {
      if (asset.mode === 'sculpt') expect(asset.sculptBrush?.type).toBeTruthy();
      else expect(asset.paintBrush?.mode).toBe(asset.mode);
    }
  });

  test('upsert uniquifies names per mode, builtin save copies', () => {
    let assets = upsertBrushAsset([], {
      id: 'asset:1',
      name: 'Clay',
      mode: 'sculpt',
      sculptBrush: defaultSculptBrush(),
    });
    assets = upsertBrushAsset(assets, {
      id: 'asset:2',
      name: 'Clay',
      mode: 'sculpt',
      sculptBrush: defaultSculptBrush(),
    });
    expect(assets.map((a) => a.name)).toEqual(['Clay', 'Clay.001']);
    // Same name in another mode does not collide.
    expect(uniqueBrushAssetName(assets, 'vertex', 'Clay')).toBe('Clay');
    const builtin = builtinBrushAssets()[0] as (typeof assets)[number];
    const copied = upsertBrushAsset(assets, builtin);
    expect(copied[copied.length - 1]?.id).not.toBe(builtin.id);
    // Replace by id keeps position.
    const replaced = upsertBrushAsset(assets, { ...assets[0], name: 'Renamed' } as never);
    expect(replaced[0]?.name).toBe('Renamed');
    expect(removeBrushAsset(replaced, 'asset:1')).toHaveLength(1);
  });

  test('junk asset lists are repaired and capped', () => {
    const assets = normalizeBrushAssets([
      null,
      { name: '' },
      { id: 'a', name: 'One', mode: 'sculpt', sculptBrush: { radius: 999 } },
      { id: 'a', name: 'Dupe', mode: 'sculpt' },
      { id: 'b', name: 'Two', mode: 'weight', paintBrush: defaultPaintBrush() },
    ]);
    expect(assets.map((a) => a.name)).toEqual(['One', 'Two']);
    expect(assets[0]?.sculptBrush?.radius).toBe(100);
    expect(assets[1]?.paintBrush?.mode).toBe('weight');
    expect(normalizeBrushAssets('nope')).toEqual([]);
  });
});

describe('stabilizer, pressure curve, normal radius', () => {
  test('stabilizer lags mid-stroke and ends exact', () => {
    const points = [dab([0, 0, 0]), dab([1, 0, 0]), dab([2, 0, 0])];
    const stabilized = stabilizeStroke(points, 1);
    expect(stabilized[1]?.co[0]).toBeLessThan(1);
    expect(stabilized[1]?.co[0]).toBeGreaterThan(0);
    expect(stabilized[2]?.co[0]).toBe(2);
    expect(stabilizeStroke(points, 0)).toBe(points);
  });

  test('pressure curve maps endpoints and midpoint', () => {
    const brush = { ...defaultSculptBrush(), pressureCurve: [0, 0.25, 1] };
    expect(sculptPressureResponse(brush, 0)).toBe(0);
    expect(sculptPressureResponse(brush, 0.5)).toBeCloseTo(0.25, 6);
    expect(sculptPressureResponse(brush, 1)).toBe(1);
    expect(sculptPressureResponse({ ...brush, pressureCurve: undefined }, 0.3)).toBeCloseTo(0.3, 6);
  });

  test('normal radius still displaces along the surface', () => {
    const cube = primitiveMesh('cube');
    const result = applySculptStroke(
      cube,
      { ...defaultSculptBrush(), radius: 0.8, strength: 1, spacing: 1, normalRadius: 0.6 },
      [dab([0, 0.5, 0])],
    );
    expect(Math.max(...result.vertices.map((v) => v[1]))).toBeGreaterThan(0.5);
  });
});
