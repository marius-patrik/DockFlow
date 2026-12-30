import { describe, expect, test } from 'bun:test';
import { applySlotOperator } from '../../../packages/client/src/lib/blender/apply-slot-operator';
import { assignFacesToSlot } from '../../../packages/client/src/lib/blender/assign-faces-to-slot';
import { defaultMaterial } from '../../../packages/client/src/lib/blender/default-material';
import { defaultPrincipled } from '../../../packages/client/src/lib/blender/default-principled';
import { exportGltf } from '../../../packages/client/src/lib/blender/export-gltf';
import { hexToLinear } from '../../../packages/client/src/lib/blender/hex-to-linear';
import { linearToHex } from '../../../packages/client/src/lib/blender/linear-to-hex';
import { materialLibrary } from '../../../packages/client/src/lib/blender/material-library';
import { materialPreviewSvg } from '../../../packages/client/src/lib/blender/material-preview-svg';
import { materialStatistics } from '../../../packages/client/src/lib/blender/material-statistics';
import { materialToGltf } from '../../../packages/client/src/lib/blender/material-to-gltf';
import { materialViewportParams } from '../../../packages/client/src/lib/blender/material-viewport-params';
import { normalizeMaterial } from '../../../packages/client/src/lib/blender/normalize-material';
import { normalizeMaterials } from '../../../packages/client/src/lib/blender/normalize-materials';
import { primitiveMesh } from '../../../packages/client/src/lib/blender/primitive-mesh';
import {
  type BlenderObject,
  defaultSceneDocument,
  identityTransform,
} from '../../../packages/client/src/lib/blender/scene-types';
import { selectFacesBySlot } from '../../../packages/client/src/lib/blender/select-faces-by-slot';
import { uniqueMaterialName } from '../../../packages/client/src/lib/blender/unique-material-name';

function cubeObject(): BlenderObject {
  return {
    id: 'cube',
    name: 'Cube',
    kind: 'mesh',
    mesh: primitiveMesh('cube'),
    transform: identityTransform(),
    color: '#ffffff',
    visible: true,
  };
}

describe('blender materials (slice 21)', () => {
  test('principled defaults + junk clamping', () => {
    const p = defaultPrincipled();
    expect(p.baseColor).toEqual([0.8, 0.8, 0.8]);
    expect(p.ior).toBe(1.5);
    expect(p.coatRoughness).toBe(0.03);
    const junk = normalizeMaterial({
      id: 'm',
      name: '  Junk  ',
      principled: { metallic: 5, roughness: -1, baseColor: [2, 'x', 0.5], ior: 0 },
      blendMode: 'nope',
      viewportColor: 'red',
    });
    expect(junk.name).toBe('Junk');
    expect(junk.principled.metallic).toBe(1);
    expect(junk.principled.roughness).toBe(0);
    expect(junk.principled.baseColor[0]).toBe(1);
    expect(junk.principled.ior).toBe(1);
    expect(junk.blendMode).toBe('opaque');
    expect(junk.viewportColor).toMatch(/^#[0-9a-f]{6}$/);
  });

  test('hex <-> linear round trip', () => {
    for (const hex of ['#000000', '#ffffff', '#c0392b', '#1d4ed8']) {
      expect(linearToHex(hexToLinear(hex))).toBe(hex);
    }
  });

  test('library presets are physical + unique', () => {
    const library = materialLibrary();
    expect(library.map((entry) => entry.name)).toEqual([
      'Default',
      'Glossy Plastic',
      'Matte Rubber',
      'Ceramic',
      'Brushed Aluminium',
      'Polished Gold',
      'Copper',
      'Glass',
      'Frosted Glass',
      'Car Paint',
      'Skin',
      'Velvet',
      'Emission',
      'Soap Film',
    ]);
    expect(new Set(library.map((e) => e.name)).size).toBe(library.length);
    const gold = library.find((e) => e.name === 'Polished Gold');
    expect(gold?.principled.metallic).toBe(1);
    const glass = library.find((e) => e.name === 'Glass');
    expect(glass?.principled.transmissionWeight).toBe(1);
    const skin = library.find((e) => e.name === 'Skin');
    expect(skin?.principled.subsurfaceWeight).toBeGreaterThan(0);
  });

  test('slots, face assignment, select, move/remove remap', () => {
    const document = defaultSceneDocument();
    const object = cubeObject();
    document.objects = [object];
    document.materials = [defaultMaterial('a', 'Red'), defaultMaterial('b', 'Blue')];
    applySlotOperator(document, object, 'add', { materialId: 'a' });
    applySlotOperator(document, object, 'add', { materialId: 'b' });
    expect(object.materialSlots).toHaveLength(2);
    assignFacesToSlot(object, 1, [0, 1]);
    expect(selectFacesBySlot(object, 1)).toEqual([0, 1]);
    expect(selectFacesBySlot(object, 0)).toHaveLength(4);
    // Moving slot 1 up remaps face indices with it.
    applySlotOperator(document, object, 'moveUp', { slotIndex: 1 });
    expect(object.materialSlots?.[0]?.materialId).toBe('b');
    expect(selectFacesBySlot(object, 0)).toEqual([0, 1]);
    // Removing it sends its faces back to slot 0.
    applySlotOperator(document, object, 'remove', { slotIndex: 0 });
    expect(object.materialSlots).toHaveLength(1);
    expect(selectFacesBySlot(object, 0)).toHaveLength(6);
    expect(() => assignFacesToSlot(object, 5)).toThrow();
  });

  test('copy/link slots from another object + statistics', () => {
    const document = defaultSceneDocument();
    const source = cubeObject();
    const target = { ...cubeObject(), id: 'cube2', name: 'Cube.001' };
    document.objects = [source, target];
    document.materials = [defaultMaterial('a', 'Shared')];
    applySlotOperator(document, source, 'add', { materialId: 'a' });
    assignFacesToSlot(source, 0);
    applySlotOperator(document, target, 'linkFromObject', { sourceObjectId: 'cube' });
    expect(target.materialSlots?.[0]).toEqual({ materialId: 'a', link: 'object' });
    const stats = materialStatistics(document);
    expect(stats.materialCount).toBe(1);
    expect(stats.materials[0]?.users).toBe(2);
    expect(stats.materials[0]?.faces).toBe(12);
  });

  test('normalize drops dangling slots + repairs face indices', () => {
    const document = defaultSceneDocument();
    const object = cubeObject();
    object.materialSlots = [
      { materialId: 'ghost', link: 'data' },
      { materialId: 'a', link: 'object' },
    ];
    if (object.mesh) object.mesh.faceMaterialIndices = [9, -2];
    document.objects = [object];
    document.materials = [defaultMaterial('a', 'A'), defaultMaterial('a', 'Dupe')];
    const materials = normalizeMaterials(document);
    expect(materials).toHaveLength(1);
    expect(object.materialSlots?.[0]?.materialId).toBeNull();
    expect(object.mesh?.faceMaterialIndices).toEqual([1, 0, 0, 0, 0, 0]);
    expect(uniqueMaterialName(materials, 'A')).toBe('A.001');
  });

  test('preview svg per type + emission glow', () => {
    const sphere = materialPreviewSvg(defaultMaterial('a', 'A'));
    expect(sphere).toContain('<circle');
    const cube = materialPreviewSvg(defaultMaterial('a', 'A', { preview: 'cube' }));
    expect(cube).toContain('<rect x="28"');
    const hair = materialPreviewSvg(defaultMaterial('a', 'A', { preview: 'hair' }));
    expect(hair).toContain('<path');
    const cloth = materialPreviewSvg(defaultMaterial('a', 'A', { preview: 'cloth' }));
    expect(cloth).toContain('Q55');
    const emissive = materialPreviewSvg(
      defaultMaterial('a', 'A', {
        principled: defaultPrincipled({ emissionColor: [1, 0.5, 0], emissionStrength: 5 }),
      }),
    );
    expect(emissive).toContain('opacity="0.45"');
  });

  test('viewport params map principled inputs', () => {
    const material = defaultMaterial('a', 'Glass', {
      blendMode: 'alphaBlend',
      backfaceCulling: true,
      principled: defaultPrincipled({
        metallic: 0.2,
        transmissionWeight: 1,
        coatWeight: 0.5,
        sheenWeight: 0.3,
        thinFilmThickness: 400,
      }),
    });
    const params = materialViewportParams(material);
    expect(params.metalness).toBe(0.2);
    expect(params.transmission).toBe(1);
    expect(params.clearcoat).toBe(0.5);
    expect(params.sheen).toBe(0.3);
    expect(params.iridescence).toBe(1);
    expect(params.transparent).toBe(true);
    expect(params.side).toBe('front');
  });

  test('glTF material extensions + per-slot primitives', () => {
    const glass = defaultMaterial('glass', 'Glass', {
      blendMode: 'alphaBlend',
      principled: defaultPrincipled({ transmissionWeight: 1, ior: 1.45, coatWeight: 0.4 }),
    });
    const gltfMaterial = materialToGltf(glass) as {
      alphaMode: string;
      extensions: Record<string, unknown>;
      extras: { dockflowMaterial: { principled: { transmissionWeight: number } } };
    };
    expect(gltfMaterial.alphaMode).toBe('BLEND');
    expect(gltfMaterial.extensions.KHR_materials_transmission).toBeDefined();
    expect(gltfMaterial.extensions.KHR_materials_ior).toBeDefined();
    expect(gltfMaterial.extensions.KHR_materials_clearcoat).toBeDefined();
    expect(gltfMaterial.extras.dockflowMaterial.principled.transmissionWeight).toBe(1);

    const document = defaultSceneDocument();
    const object = cubeObject();
    document.objects = [object];
    document.materials = [defaultMaterial('a', 'Red'), glass];
    applySlotOperator(document, object, 'add', { materialId: 'a' });
    applySlotOperator(document, object, 'add', { materialId: 'glass' });
    assignFacesToSlot(object, 1, [0, 1]);
    const exported = JSON.parse(exportGltf(document, 'mat-smoke')) as {
      materials: Array<{ name: string }>;
      meshes: Array<{ primitives: Array<{ material: number; indices: number }> }>;
      accessors: Array<{ count: number }>;
    };
    expect(exported.meshes[0]?.primitives).toHaveLength(2);
    expect(exported.materials.map((m) => m.name).sort()).toEqual(['Glass', 'Red']);
    const counts = (exported.meshes[0]?.primitives ?? []).map(
      (primitive) => exported.accessors[primitive.indices]?.count,
    );
    expect(counts.sort()).toEqual([12, 24]);
  });
});
