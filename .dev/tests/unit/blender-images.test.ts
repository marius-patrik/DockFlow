import { describe, expect, test } from 'bun:test';
import { applyImageOperator } from '../../../packages/client/src/lib/blender/apply-image-operator';
import { applyPaintSlotOperator } from '../../../packages/client/src/lib/blender/apply-paint-slot-operator';
import { applyShaderNodeOperator } from '../../../packages/client/src/lib/blender/apply-shader-node-operator';
import { applySlotOperator } from '../../../packages/client/src/lib/blender/apply-slot-operator';
import { compositePaintChannel } from '../../../packages/client/src/lib/blender/composite-paint-channel';
import { defaultImage } from '../../../packages/client/src/lib/blender/default-image';
import { defaultMaterial } from '../../../packages/client/src/lib/blender/default-material';
import { defaultShaderTree } from '../../../packages/client/src/lib/blender/default-shader-tree';
import { evaluateShaderTree } from '../../../packages/client/src/lib/blender/evaluate-shader-tree';
import { exportGltf } from '../../../packages/client/src/lib/blender/export-gltf';
import { imagePixels } from '../../../packages/client/src/lib/blender/image-pixels';
import { imageStatistics } from '../../../packages/client/src/lib/blender/image-statistics';
import { normalizeImages } from '../../../packages/client/src/lib/blender/normalize-images';
import { paintTextureStroke } from '../../../packages/client/src/lib/blender/paint-texture-stroke';
import { primitiveMesh } from '../../../packages/client/src/lib/blender/primitive-mesh';
import { sampleEnvironment } from '../../../packages/client/src/lib/blender/sample-environment';
import { sampleImage } from '../../../packages/client/src/lib/blender/sample-image';
import { samplePaintChannel } from '../../../packages/client/src/lib/blender/sample-paint-channel';
import {
  type BlenderSceneDocument,
  defaultSceneDocument,
  identityTransform,
} from '../../../packages/client/src/lib/blender/scene-types';
import { setImagePixels } from '../../../packages/client/src/lib/blender/set-image-pixels';

function docWithMaterial(): BlenderSceneDocument {
  const doc = defaultSceneDocument();
  doc.materials = [defaultMaterial('m', 'M')];
  doc.images = [defaultImage('img', 'Paint', { width: 64, height: 64, generatedType: 'uvGrid' })];
  return doc;
}

describe('image data-blocks', () => {
  test('normalisation repairs junk, dedupes ids, uniquifies names', () => {
    const doc = defaultSceneDocument();
    doc.images = [
      { id: 'a', name: 'Tex', width: 9999, height: -3 } as never,
      { id: 'a', name: 'Tex' } as never,
      { id: 'b', name: 'Tex', colorSpace: 'bogus', pixelsBase64: '!!!' } as never,
    ];
    const images = normalizeImages(doc);
    expect(images.length).toBe(2);
    expect(images[0]?.width).toBe(512);
    expect(images[0]?.height).toBe(1);
    expect(images[1]?.name).toBe('Tex.001');
    expect(images[1]?.colorSpace).toBe('sRGB');
    expect(images[1]?.pixelsBase64).toBeUndefined();
  });

  test('generated patterns are deterministic and distinct', () => {
    const blank = defaultImage('a', 'A', { width: 16, height: 16 });
    const grid = defaultImage('b', 'B', { width: 16, height: 16, generatedType: 'uvGrid' });
    const color = defaultImage('c', 'C', { width: 16, height: 16, generatedType: 'colorGrid' });
    expect(imagePixels(blank)).toEqual(imagePixels(blank));
    expect(imagePixels(grid)).not.toEqual(imagePixels(blank));
    expect(imagePixels(color)).not.toEqual(imagePixels(grid));
    // Blank 0.8 linear -> sRGB byte ~ 0.906*255.
    expect(imagePixels(blank)[0]).toBeGreaterThan(225);
  });

  test('sampling honours extension, interpolation and colour space', () => {
    const image = defaultImage('a', 'A', { width: 2, height: 1, colorSpace: 'nonColor' });
    setImagePixels(image, new Uint8Array([255, 0, 0, 255, 0, 0, 255, 128]));
    const left = sampleImage(image, [0.25, 0.5], { interpolation: 'closest' });
    expect(left.color).toEqual([1, 0, 0]);
    const right = sampleImage(image, [0.75, 0.5], { interpolation: 'closest' });
    expect(right.color).toEqual([0, 0, 1]);
    expect(right.alpha).toBeCloseTo(128 / 255, 5);
    // Repeat wraps, clip returns transparent, extend clamps, mirror reflects.
    expect(sampleImage(image, [1.25, 0.5], { interpolation: 'closest' }).color).toEqual([1, 0, 0]);
    expect(sampleImage(image, [1.25, 0.5], { extension: 'clip' }).alpha).toBe(0);
    expect(
      sampleImage(image, [5, 0.5], { extension: 'extend', interpolation: 'closest' }).color,
    ).toEqual([0, 0, 1]);
    expect(
      sampleImage(image, [1.75, 0.5], { extension: 'mirror', interpolation: 'closest' }).color,
    ).toEqual([1, 0, 0]);
    // sRGB decode darkens mid grey into linear.
    const srgb = defaultImage('s', 'S', { width: 1, height: 1, colorSpace: 'sRGB' });
    setImagePixels(srgb, new Uint8Array([128, 128, 128, 255]));
    expect(sampleImage(srgb, [0.5, 0.5]).color[0]).toBeCloseTo(0.2158, 3);
    const linear = defaultImage('l', 'L', { width: 1, height: 1, colorSpace: 'linear' });
    setImagePixels(linear, new Uint8Array([128, 128, 128, 255]));
    expect(sampleImage(linear, [0.5, 0.5]).color[0]).toBeCloseTo(128 / 255, 5);
  });

  test('environment sampling maps direction to equirect UV', () => {
    const image = defaultImage('e', 'E', { width: 4, height: 2, colorSpace: 'nonColor' });
    const pixels = new Uint8Array(4 * 2 * 4);
    for (let i = 0; i < 8; i++) pixels.set([i * 30, 0, 0, 255], i * 4);
    setImagePixels(image, pixels);
    const up = sampleEnvironment(image, [0, 0.99, 0.1], { interpolation: 'closest' });
    const down = sampleEnvironment(image, [0, -0.99, 0.1], { interpolation: 'closest' });
    expect(up.color[0]).not.toBe(down.color[0]);
  });

  test('operators duplicate/pack/reload/purge with fake user', () => {
    const doc = docWithMaterial();
    applyImageOperator(doc, 'duplicate', 'img', 'img2');
    expect(doc.images?.length).toBe(2);
    expect(doc.images?.[1]?.name).toBe('Paint Copy');
    applyImageOperator(doc, 'pack', 'img');
    expect(doc.images?.[0]?.pixelsBase64).toBeTruthy();
    expect(doc.images?.[0]?.source).toBe('packed');
    // Generated reload clears packed pixels.
    const gen = defaultImage('g', 'G', { width: 8, height: 8, generatedType: 'colorGrid' });
    doc.images?.push(gen);
    applyImageOperator(doc, 'pack', 'g');
    gen.source = 'generated';
    applyImageOperator(doc, 'reload', 'g');
    expect(gen.pixelsBase64).toBeUndefined();
    // Purge keeps fake-user and used images.
    const material = doc.materials?.[0] as never;
    applyPaintSlotOperator(doc, material, 'add', { slot: { imageId: 'img' }, newId: 's1' });
    const copy = doc.images?.find((i) => i.id === 'img2');
    if (copy) copy.fakeUser = true;
    applyImageOperator(doc, 'purgeUnused');
    expect(doc.images?.map((i) => i.id).sort()).toEqual(['img', 'img2']);
    expect(imageStatistics(doc).users.img).toBe(1);
  });
});

describe('texture paint', () => {
  test('stroke paints texels, materialises packed, respects falloff', () => {
    const image = defaultImage('a', 'A', {
      width: 64,
      height: 64,
      generatedColor: [0, 0, 0, 1],
    });
    const touched = paintTextureStroke(image, {
      points: [[0.5, 0.5]],
      radius: 0.1,
      color: [1, 0, 0],
      strength: 1,
      blendMode: 'mix',
      falloff: 0,
    });
    expect(touched).toBeGreaterThan(50);
    expect(image.pixelsBase64).toBeTruthy();
    expect(image.source).toBe('packed');
    const centre = sampleImage(image, [0.5, 0.5], { interpolation: 'closest' });
    expect(centre.color[0]).toBeCloseTo(1, 2);
    const corner = sampleImage(image, [0.02, 0.02], { interpolation: 'closest' });
    expect(corner.color[0]).toBeCloseTo(0, 2);
  });

  test('paint slot stack composites channels with blend + opacity', () => {
    const doc = docWithMaterial();
    const material = doc.materials?.[0] as never;
    const red = defaultImage('red', 'Red', { width: 8, height: 8, generatedColor: [1, 0, 0, 1] });
    doc.images?.push(red);
    applyPaintSlotOperator(doc, material, 'add', {
      slot: { channel: 'baseColor', imageId: 'red', opacity: 0.5 },
      newId: 's1',
    });
    const mixed = samplePaintChannel(doc, material, 'baseColor', [0.5, 0.5], [0, 0, 1]);
    expect(mixed[0]).toBeCloseTo(0.5, 2);
    expect(mixed[2]).toBeCloseTo(0.5, 2);
    // Other channels untouched.
    expect(samplePaintChannel(doc, material, 'roughness', [0.5, 0.5], [0.2, 0.2, 0.2])).toEqual([
      0.2, 0.2, 0.2,
    ]);
    const composite = compositePaintChannel(doc, material, 'baseColor', [0, 0, 1], 16);
    expect(composite?.width).toBe(16);
    expect(compositePaintChannel(doc, material, 'metallic', [0, 0, 0])).toBeNull();
  });

  test('slot operators move/duplicate/update/remove', () => {
    const doc = docWithMaterial();
    const material = doc.materials?.[0] as never;
    applyPaintSlotOperator(doc, material, 'add', { slot: { name: 'One' }, newId: 's1' });
    applyPaintSlotOperator(doc, material, 'add', { slot: { name: 'Two' }, newId: 's2' });
    applyPaintSlotOperator(doc, material, 'moveUp', { index: 1 });
    expect(
      (material as { paintSlots: Array<{ name: string }> }).paintSlots.map((s) => s.name),
    ).toEqual(['Two', 'One']);
    applyPaintSlotOperator(doc, material, 'duplicate', { index: 0, newId: 's3' });
    expect((material as { paintSlots: unknown[] }).paintSlots.length).toBe(3);
    applyPaintSlotOperator(doc, material, 'update', {
      index: 0,
      slot: { channel: 'roughness', opacity: 0.25 },
    });
    expect(
      (material as { paintSlots: Array<{ channel: string; opacity: number }> }).paintSlots[0],
    ).toMatchObject({ channel: 'roughness', opacity: 0.25 });
    applyPaintSlotOperator(doc, material, 'remove', { index: 0 });
    expect((material as { paintSlots: unknown[] }).paintSlots.length).toBe(2);
  });

  test('image texture node samples the data-block; missing is magenta', () => {
    const doc = docWithMaterial();
    const material = doc.materials?.[0] as ReturnType<typeof defaultMaterial>;
    material.nodeTree = defaultShaderTree(material);
    applyShaderNodeOperator(material, 'add', { nodeType: 'imageTexture' });
    const imageNode = material.nodeTree.nodes.find((n) => n.type === 'imageTexture');
    const principled = material.nodeTree.nodes.find((n) => n.type === 'principled');
    applyShaderNodeOperator(material, 'link', {
      link: {
        fromNode: imageNode?.id as string,
        fromSocket: 'Color',
        toNode: principled?.id as string,
        toSocket: 'Base Color',
      },
    });
    const missing = evaluateShaderTree(material, { uv: [0.5, 0.5] }, doc.images);
    expect(missing.principled.baseColor).toEqual([0.8, 0.2, 0.8]);
    applyShaderNodeOperator(material, 'setProp', {
      nodeId: imageNode?.id,
      prop: 'image',
      propValue: 'img',
    });
    const sampled = evaluateShaderTree(material, { uv: [0.5, 0.5] }, doc.images);
    expect(sampled.principled.baseColor).not.toEqual([0.8, 0.2, 0.8]);
  });

  test('glTF export embeds baseColorTexture for paint slots', () => {
    const doc = docWithMaterial();
    const cube = {
      id: 'cube',
      name: 'Cube',
      kind: 'mesh' as const,
      mesh: primitiveMesh('cube'),
      transform: identityTransform(),
      color: '#ffffff',
      visible: true,
    };
    doc.objects = [cube];
    applySlotOperator(doc, cube, 'add', { materialId: 'm' });
    // Slot operator renormalises materials; re-fetch the live one.
    const live = doc.materials?.[0] as ReturnType<typeof defaultMaterial>;
    expect(live).toBeTruthy();
    applyPaintSlotOperator(doc, live, 'add', {
      slot: { channel: 'baseColor', imageId: 'img' },
      newId: 's1',
    });
    const gltf = JSON.parse(exportGltf(doc, 'paint')) as {
      images?: Array<{ mimeType: string; uri: string }>;
      textures?: unknown[];
      materials: Array<{
        pbrMetallicRoughness: { baseColorTexture?: { index: number } };
      }>;
    };
    expect(gltf.images?.[0]?.mimeType).toBe('image/png');
    expect(gltf.images?.[0]?.uri.startsWith('data:image/png;base64,iVBOR')).toBe(true);
    expect(gltf.textures?.length).toBe(1);
    expect(gltf.materials[0]?.pbrMetallicRoughness.baseColorTexture?.index).toBe(0);
  });
});
