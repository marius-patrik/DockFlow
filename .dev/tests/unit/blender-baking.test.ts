import { describe, expect, test } from 'bun:test';
import {
  BAKE_TYPE_CATALOGUE,
  BAKE_TYPES,
  bakeImageName,
  bakeObject,
  normalizeBakeSettings,
} from '../../../packages/client/src/lib/blender/baking';
import { defaultMaterial } from '../../../packages/client/src/lib/blender/default-material';
import { primitiveMesh } from '../../../packages/client/src/lib/blender/primitive-mesh';
import {
  type BlenderSceneDocument,
  defaultSceneDocument,
  identityTransform,
} from '../../../packages/client/src/lib/blender/scene-types';
import { unwrapMesh } from '../../../packages/client/src/lib/blender/uv-unwrap';

function docWithCube(materialPatch = {}): BlenderSceneDocument {
  const doc = defaultSceneDocument();
  const cube = doc.objects[0] as NonNullable<(typeof doc.objects)[number]>;
  cube.mesh = unwrapMesh(primitiveMesh('cube'), 'smart');
  const material = defaultMaterial('m', 'M', {
    principled: {
      baseColor: [1, 0, 0],
      roughness: 0.25,
      metallic: 0.75,
      emissionColor: [0, 1, 0],
      emissionStrength: 2,
      ...materialPatch,
    } as never,
  });
  doc.materials = [material];
  cube.materialSlots = [{ materialId: 'm', link: 'data' }];
  cube.activeMaterialSlot = 0;
  cube.mesh.faceMaterialIndices = cube.mesh.faces.map(() => 0);
  return doc;
}

const centre = (pixels: Uint8Array, width: number, height: number) => {
  const o = (Math.floor(height / 2) * width + Math.floor(width / 2)) * 4;
  return [pixels[o], pixels[o + 1], pixels[o + 2], pixels[o + 3]];
};
const coveredMean = (pixels: Uint8Array, channel: number) => {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] === 0) continue;
    sum += pixels[i + channel] as number;
    count += 1;
  }
  return count ? sum / count : 0;
};

describe('baking', () => {
  test('settings normalisation clamps junk; naming pattern expands', () => {
    const settings = normalizeBakeSettings({
      type: 'bogus',
      width: 99999,
      height: 2,
      margin: -5,
      udimTile: 5,
      passes: { direct: false },
    } as never);
    expect(settings.type).toBe('combined');
    expect(settings.width).toBe(512);
    expect(settings.height).toBe(16);
    expect(settings.margin).toBe(0);
    expect(settings.udimTile).toBe(1001);
    expect(settings.passes.direct).toBe(false);
    expect(settings.passes.indirect).toBe(true);
    expect(
      bakeImageName('{object}_{material}_{type}_{tile}', {
        object: 'Cube',
        material: 'Paint',
        type: 'ao',
        tile: 1002,
      }),
    ).toBe('Cube_Paint_ao_1002');
    expect(BAKE_TYPE_CATALOGUE.map((entry) => entry.type)).toEqual([...BAKE_TYPES]);
  });

  test('combined bake covers UV islands, is deterministic, red material reads red', () => {
    const doc = docWithCube();
    const a = bakeObject(doc, 'cube', { type: 'combined', width: 64, height: 64, margin: 4 });
    const b = bakeObject(doc, 'cube', { type: 'combined', width: 64, height: 64, margin: 4 });
    expect(a.pixels).toEqual(b.pixels);
    expect(a.coverage).toBeGreaterThan(0.1);
    expect(a.texelsWritten).toBeGreaterThan(400);
    expect(coveredMean(a.pixels, 0)).toBeGreaterThan(coveredMean(a.pixels, 2));
    expect(a.colorSpace).toBe('sRGB');
    expect(a.warnings).toEqual([]);
  });

  test('data bakes: roughness/metallic/emission/uv/position/normal values', () => {
    const doc = docWithCube();
    const rough = bakeObject(doc, 'cube', { type: 'roughness', width: 32, height: 32, margin: 0 });
    expect(coveredMean(rough.pixels, 0)).toBeCloseTo(0.25 * 255, -1);
    expect(rough.colorSpace).toBe('nonColor');
    const metal = bakeObject(doc, 'cube', { type: 'metallic', width: 32, height: 32, margin: 0 });
    expect(coveredMean(metal.pixels, 0)).toBeCloseTo(0.75 * 255, -1);
    const emission = bakeObject(doc, 'cube', {
      type: 'emission',
      width: 32,
      height: 32,
      margin: 0,
    });
    expect(coveredMean(emission.pixels, 1)).toBeGreaterThan(200);
    expect(coveredMean(emission.pixels, 0)).toBeLessThan(5);
    const uv = bakeObject(doc, 'cube', { type: 'uv', width: 32, height: 32, margin: 0 });
    expect(coveredMean(uv.pixels, 2)).toBe(0);
    expect(coveredMean(uv.pixels, 0)).toBeGreaterThan(20);
    const position = bakeObject(doc, 'cube', {
      type: 'position',
      width: 32,
      height: 32,
      margin: 0,
    });
    expect(coveredMean(position.pixels, 1)).toBeGreaterThan(20);
    const normal = bakeObject(doc, 'cube', { type: 'normal', width: 32, height: 32, margin: 0 });
    // Flat tangent-space normal: blue channel dominant.
    expect(coveredMean(normal.pixels, 2)).toBeGreaterThan(200);
  });

  test('ao + shadow respond to an occluder; environment gradient when worldless', () => {
    const open = docWithCube();
    const aoOpen = bakeObject(open, 'cube', { type: 'ao', width: 32, height: 32, margin: 0 });
    const blocked = docWithCube();
    blocked.objects.push({
      id: 'lid',
      name: 'Lid',
      kind: 'primitive',
      primitive: 'cube',
      transform: { position: [0, 2.2, 0], rotation: [0, 0, 0], scale: [6, 0.2, 6] },
      color: '#888888',
      visible: true,
    });
    const aoBlocked = bakeObject(blocked, 'cube', { type: 'ao', width: 32, height: 32, margin: 0 });
    expect(coveredMean(aoBlocked.pixels, 0)).toBeLessThan(coveredMean(aoOpen.pixels, 0));
    const shadow = bakeObject(blocked, 'cube', {
      type: 'shadow',
      width: 32,
      height: 32,
      margin: 0,
    });
    expect(coveredMean(shadow.pixels, 0)).toBeLessThan(250);
    open.worlds = [];
    open.activeWorldId = undefined;
    const env = bakeObject(open, 'cube', { type: 'environment', width: 32, height: 32, margin: 0 });
    expect(env.coverage).toBeGreaterThan(0.1);
    expect(coveredMean(env.pixels, 2)).toBeGreaterThan(coveredMean(env.pixels, 0));
  });

  test('margin dilates beyond islands; primitive without UVs smart-unwraps with warning', () => {
    const doc = defaultSceneDocument();
    const noMargin = bakeObject(doc, 'cube', { type: 'diffuse', width: 64, height: 64, margin: 0 });
    expect(noMargin.warnings.some((w) => w.includes('smart UV'))).toBe(true);
    const withMargin = bakeObject(doc, 'cube', {
      type: 'diffuse',
      width: 64,
      height: 64,
      margin: 8,
    });
    const alphaCount = (pixels: Uint8Array) => {
      let count = 0;
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] === 255) count += 1;
      return count;
    };
    expect(alphaCount(withMargin.pixels)).toBeGreaterThan(alphaCount(noMargin.pixels));
    expect(withMargin.texelsWritten).toBe(noMargin.texelsWritten);
  });

  test('selected-to-active shades from the source object material', () => {
    const doc = docWithCube();
    // Source: blue sphere overlapping the cube.
    const sourceMaterial = defaultMaterial('src', 'Source', {
      principled: { baseColor: [0, 0, 1] } as never,
    });
    doc.materials = [...(doc.materials ?? []), sourceMaterial];
    doc.objects.push({
      id: 'source',
      name: 'Source',
      kind: 'primitive',
      primitive: 'sphere',
      mesh: unwrapMesh(primitiveMesh('sphere'), 'smart'),
      transform: { position: [0, 1, 0], rotation: [0, 0, 0], scale: [1.4, 1.4, 1.4] },
      color: '#0000ff',
      visible: true,
      materialSlots: [{ materialId: 'src', link: 'data' }],
      activeMaterialSlot: 0,
    });
    const result = bakeObject(
      doc,
      'cube',
      { type: 'diffuse', width: 32, height: 32, margin: 0, selectedToActive: true },
      { sourceObjectIds: ['source'] },
    );
    expect(result.coverage).toBeGreaterThan(0.1);
    expect(coveredMean(result.pixels, 2)).toBeGreaterThan(coveredMean(result.pixels, 0));
  });

  test('glossy/transmission/vector displacement + unknown object refusal', () => {
    const doc = docWithCube({ transmissionWeight: 0.8 });
    const glossy = bakeObject(doc, 'cube', { type: 'glossy', width: 32, height: 32, margin: 0 });
    expect(glossy.coverage).toBeGreaterThan(0.1);
    const transmission = bakeObject(doc, 'cube', {
      type: 'transmission',
      width: 32,
      height: 32,
      margin: 0,
    });
    expect(coveredMean(transmission.pixels, 0)).toBeGreaterThan(
      coveredMean(transmission.pixels, 2),
    );
    const displacement = bakeObject(doc, 'cube', {
      type: 'vectorDisplacement',
      width: 32,
      height: 32,
      margin: 0,
    });
    // No displacement: centred 0.5 grey.
    expect(coveredMean(displacement.pixels, 0)).toBeCloseTo(128, -1);
    expect(() => bakeObject(doc, 'nope', {})).toThrow('Object not found');
    const empty = docWithCube();
    empty.objects.push({
      id: 'empty',
      name: 'Empty',
      kind: 'empty',
      transform: identityTransform(),
      color: '#ffffff',
      visible: true,
    });
    expect(() => bakeObject(empty, 'empty', {})).toThrow('no mesh geometry');
    expect(centre(displacement.pixels, 32, 32)[3]).toBeDefined();
  });
});
