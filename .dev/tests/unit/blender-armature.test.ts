import { describe, expect, test } from 'bun:test';
import {
  applyArmatureOperator,
  boneHierarchy,
  computeSkinWeights,
  defaultArmature,
  defaultBone,
  deformVertices,
  evaluateArmature,
  mirrorBoneName,
  motionPaths,
  normalizeArmatures,
  selectCollectionBones,
  selectMirrorBones,
} from '../../../packages/client/src/lib/blender/armature';
import { defaultSceneDocument } from '../../../packages/client/src/lib/blender/scene-types';

function sceneWithArmature() {
  const document = defaultSceneDocument();
  const armature = defaultArmature();
  armature.bones = [
    { ...defaultBone('Root', [0, 0, 0], [0, 0, 1]), id: 'root' },
    {
      ...defaultBone('Arm.L', [0, 0, 1], [1, 0, 1]),
      id: 'arm-l',
      parentId: 'root',
      connected: true,
    },
  ];
  document.armatures = [armature];
  return { document, armature };
}

describe('blender armature', () => {
  test('normalize repairs junk, dedupes names, breaks cycles', () => {
    const { document, armature } = sceneWithArmature();
    armature.bones.push({ ...defaultBone('Root', [0, 0, 0], [0, 0, 1]), id: 'root' });
    const first = armature.bones[0];
    if (first) first.parentId = 'arm-l';
    normalizeArmatures(document);
    const names = armature.bones.map((bone) => bone.name);
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(armature.bones.map((bone) => bone.id)).size).toBe(armature.bones.length);
    // cycle broken somewhere
    expect(armature.bones.some((bone) => !bone.parentId)).toBe(true);
  });

  test('edit operators: extrude, subdivide, duplicate, dissolve, delete', () => {
    const { document, armature } = sceneWithArmature();
    applyArmatureOperator(document, 'extrudeBone', { boneId: 'arm-l' });
    expect(armature.bones.length).toBe(3);
    const extruded = armature.bones[2];
    expect(extruded?.parentId).toBe('arm-l');
    expect(extruded?.head).toEqual([1, 0, 1]);

    applyArmatureOperator(document, 'subdivideBone', { boneId: 'root', amount: 1 });
    expect(armature.bones.length).toBe(4);

    applyArmatureOperator(document, 'duplicateBone', { boneId: 'arm-l' });
    expect(armature.bones.length).toBe(6);

    const root = armature.bones.find((bone) => bone.id === 'root');
    applyArmatureOperator(document, 'dissolveBone', { boneId: root?.id });
    expect(armature.bones.some((bone) => bone.id === 'root')).toBe(false);

    const before = armature.bones.length;
    applyArmatureOperator(document, 'deleteBone', { boneId: 'arm-l' });
    expect(armature.bones.length).toBeLessThan(before);
  });

  test('FK pose evaluation rotates child chain; rest mode ignores pose', () => {
    const { document, armature } = sceneWithArmature();
    applyArmatureOperator(document, 'setPose', {
      boneId: 'root',
      pose: { rotation: [0, 0, Math.PI / 2] },
    });
    const evaluation = evaluateArmature(armature);
    const arm = evaluation.bones.find((bone) => bone.id === 'arm-l');
    // Arm head rides root rotation: [0,0,1] stays, tail swings to +Y.
    expect(arm?.head[2]).toBeCloseTo(1);
    expect(arm?.tail[0]).toBeCloseTo(0, 5);
    expect(arm?.tail[1]).toBeCloseTo(1, 5);

    armature.posePosition = 'rest';
    const rest = evaluateArmature(armature).bones.find((bone) => bone.id === 'arm-l');
    expect(rest?.tail).toEqual([1, 0, 1]);
  });

  test('pose library blend, clear pose, apply as rest', () => {
    const { document, armature } = sceneWithArmature();
    applyArmatureOperator(document, 'setPose', {
      boneId: 'root',
      pose: { rotation: [0, 0, 1] },
    });
    applyArmatureOperator(document, 'savePoseAsset', { name: 'Twist' });
    applyArmatureOperator(document, 'clearPose', { tool: 'all' });
    expect(armature.bones[0]?.pose.rotation).toEqual([0, 0, 0]);
    applyArmatureOperator(document, 'applyPoseAsset', { blend: 0.5 });
    expect(armature.bones[0]?.pose.rotation[2]).toBeCloseTo(0.5);
    applyArmatureOperator(document, 'applyPoseAsRest');
    expect(armature.bones[0]?.pose.rotation).toEqual([0, 0, 0]);
    expect(motionPaths(armature)[0]?.points.length).toBe(1);
  });

  test('collections, selection helpers, mirror names', () => {
    const { document, armature } = sceneWithArmature();
    expect(mirrorBoneName('Arm.L')).toBe('Arm.R');
    expect(mirrorBoneName('LeftLeg')).toBe('RightLeg');
    applyArmatureOperator(document, 'symmetrize');
    expect(armature.bones.some((bone) => bone.name === 'Arm.R')).toBe(true);
    expect(selectMirrorBones(armature, ['arm-l']).length).toBe(1);
    expect(boneHierarchy(armature, 'root')).toContain('arm-l');

    applyArmatureOperator(document, 'addCollection', { name: 'Controls' });
    const collection = armature.collections.find((entry) => entry.name === 'Controls');
    applyArmatureOperator(document, 'assignCollection', {
      boneId: 'arm-l',
      collectionId: collection?.id,
    });
    expect(selectCollectionBones(armature, collection?.id ?? '')).toEqual(['arm-l']);
  });

  test('skinning weights normalise; envelope and empty modes', () => {
    const { armature } = sceneWithArmature();
    const vertices: Array<[number, number, number]> = [
      [0, 0, 0.5],
      [1, 0, 1],
      [5, 5, 5],
    ];
    const automatic = computeSkinWeights(armature, vertices, 'automatic');
    for (let index = 0; index < vertices.length; index++) {
      const total = Object.values(automatic).reduce((sum, column) => sum + (column[index] ?? 0), 0);
      expect(total).toBeCloseTo(1);
    }
    expect(automatic['Arm.L']?.[1]).toBeGreaterThan(automatic.Root?.[1] ?? 0);
    const envelope = computeSkinWeights(armature, vertices, 'envelope');
    expect(envelope.Root?.[2]).toBe(0);
    const empty = computeSkinWeights(armature, vertices, 'empty');
    expect(
      Object.values(empty)
        .flat()
        .every((weight) => weight === 0),
    ).toBe(true);
  });

  test('skin operator writes vertex groups; deform moves vertices; weight tools', () => {
    const { document, armature } = sceneWithArmature();
    const cube = document.objects[0];
    if (!cube) throw new Error('cube');
    cube.mesh = {
      vertices: [
        [0, 0, 0],
        [1, 0, 1],
      ],
      faces: [],
    };
    applyArmatureOperator(document, 'skin', { objectId: cube.id, mode: 'automatic' });
    const groups = cube.mesh.paint?.vertexGroups ?? [];
    expect(groups.map((group) => group.name).sort()).toEqual(['Arm.L', 'Root']);
    expect(armature.skinBindings[0]?.mode).toBe('automatic');

    const weights = Object.fromEntries(groups.map((group) => [group.name, group.weights]));
    const rest = deformVertices(armature, cube.mesh.vertices, weights);
    expect(rest[1]?.[0]).toBeCloseTo(1, 1);
    applyArmatureOperator(document, 'setPose', {
      boneId: 'root',
      pose: { rotation: [0, 0, Math.PI / 2] },
    });
    const posed = deformVertices(armature, cube.mesh.vertices, weights);
    expect(posed[1]?.[1]).toBeGreaterThan(0.5);

    applyArmatureOperator(document, 'weightTool', {
      objectId: cube.id,
      tool: 'clean',
      amount: 0.9,
    });
    applyArmatureOperator(document, 'weightTool', {
      objectId: cube.id,
      tool: 'normalizeAll',
    });
    const cleaned = cube.mesh.paint?.vertexGroups ?? [];
    for (let index = 0; index < 2; index++) {
      const total = cleaned.reduce((sum, group) => sum + (group.weights[index] ?? 0), 0);
      expect(total === 0 || Math.abs(total - 1) < 1e-6).toBe(true);
    }
  });

  test('constraints modelled with unsolved warning; separate bones', () => {
    const { document, armature } = sceneWithArmature();
    applyArmatureOperator(document, 'addConstraint', {
      boneId: 'arm-l',
      constraintType: 'ik',
      constraint: { targetBone: 'Root' },
    });
    const evaluation = evaluateArmature(armature);
    expect(evaluation.warnings.some((warning) => warning.includes('ik'))).toBe(true);

    applyArmatureOperator(document, 'separateBones', { boneIds: ['arm-l'] });
    expect(document.armatures?.length).toBe(2);
    expect(armature.bones.map((bone) => bone.id)).toEqual(['root']);
  });
});
