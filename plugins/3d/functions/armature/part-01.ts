/** Part 1 of 2 — split from ../armature.ts; entry re-exports all parts. */

import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import type {
  BlenderArmature,
  BlenderBone,
  BlenderBoneConstraintType,
  BlenderPoseTransform,
  BlenderSceneDocument,
  BlenderSkinMode,
  Vec3,
} from '../scene-types';

export const ARMATURE_DISPLAYS = ['octahedral', 'stick', 'bBone', 'envelope', 'wire'] as const;
export const BONE_CONSTRAINT_TYPES: BlenderBoneConstraintType[] = [
  'ik',
  'splineIk',
  'stretchTo',
  'copyLocation',
  'copyRotation',
  'copyScale',
  'copyTransforms',
  'action',
  'limitLocation',
  'limitRotation',
  'dampedTrack',
  'trackTo',
];
export const SKIN_MODES: BlenderSkinMode[] = ['automatic', 'envelope', 'empty'];
export const ARMATURE_CATALOGUE = {
  displays: ARMATURE_DISPLAYS,
  constraintTypes: BONE_CONSTRAINT_TYPES,
  skinModes: SKIN_MODES,
  unsolvedConstraints: ['ik', 'splineIk', 'stretchTo'],
};

export const clamp = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
export const num = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;
export const vec = (value: unknown, fallback: Vec3): Vec3 =>
  Array.isArray(value) && value.length === 3
    ? [num(value[0], fallback[0]), num(value[1], fallback[1]), num(value[2], fallback[2])]
    : [...fallback];
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scaleVec = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerpVec = (a: Vec3, b: Vec3, t: number): Vec3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

/** Euler XYZ rotation of a vector (radians). */
export function rotateEuler(v: Vec3, euler: Vec3): Vec3 {
  const [x, y, z] = euler;
  let [a, b, c] = v;
  // X
  [b, c] = [b * Math.cos(x) - c * Math.sin(x), b * Math.sin(x) + c * Math.cos(x)];
  // Y
  [a, c] = [a * Math.cos(y) + c * Math.sin(y), -a * Math.sin(y) + c * Math.cos(y)];
  // Z
  [a, b] = [a * Math.cos(z) - b * Math.sin(z), a * Math.sin(z) + b * Math.cos(z)];
  return [a, b, c];
}

let counter = 0;
export const nextId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${counter++}`;

export const identityPose = (): BlenderPoseTransform => ({
  location: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
});

export function defaultBone(name: string, head: Vec3, tail: Vec3): BlenderBone {
  return {
    id: nextId('bone'),
    name,
    head,
    tail,
    roll: 0,
    envelopeDistance: 0.25,
    envelopeHeadRadius: 0.1,
    envelopeTailRadius: 0.05,
    bboneSegments: 1,
    bboneEasing: 0,
    inheritScale: true,
    inheritRotation: true,
    localLocation: true,
    connected: false,
    deform: true,
    collections: [],
    customShapeScale: 1,
    customShapeWireframe: false,
    pose: identityPose(),
    constraints: [],
  };
}

export function defaultArmature(objectId?: string): BlenderArmature {
  return {
    id: nextId('armature'),
    name: 'Armature',
    ...(objectId ? { objectId } : {}),
    displayType: 'octahedral',
    showNames: false,
    showAxes: false,
    inFront: false,
    fadeUnselected: false,
    posePosition: 'pose',
    bones: [defaultBone('Bone', [0, 0, 0], [0, 0, 1])],
    collections: [
      { id: nextId('collection'), name: 'Bones', solo: false, hidden: false, color: '#e8b34b' },
    ],
    poseLibrary: [],
    skinBindings: [],
  };
}

export function normalizePose(raw: unknown): BlenderPoseTransform {
  const pose = (raw ?? {}) as Partial<BlenderPoseTransform>;
  return {
    location: vec(pose.location, [0, 0, 0]),
    rotation: vec(pose.rotation, [0, 0, 0]),
    scale: vec(pose.scale, [1, 1, 1]),
  };
}

/** Junk-repair every armature in place; returns the list. */
export function normalizeArmatures(document: BlenderSceneDocument): BlenderArmature[] {
  if (!Array.isArray(document.armatures)) document.armatures = [];
  const seenArmatures = new Set<string>();
  for (const armature of document.armatures) {
    if (!armature.id || seenArmatures.has(armature.id)) armature.id = nextId('armature');
    seenArmatures.add(armature.id);
    armature.name = typeof armature.name === 'string' && armature.name ? armature.name : 'Armature';
    if (!ARMATURE_DISPLAYS.includes(armature.displayType)) armature.displayType = 'octahedral';
    armature.posePosition = armature.posePosition === 'rest' ? 'rest' : 'pose';
    armature.showNames = !!armature.showNames;
    armature.showAxes = !!armature.showAxes;
    armature.inFront = !!armature.inFront;
    armature.fadeUnselected = !!armature.fadeUnselected;
    if (!Array.isArray(armature.collections)) armature.collections = [];
    const collectionIds = new Set<string>();
    for (const collection of armature.collections) {
      if (!collection.id || collectionIds.has(collection.id)) collection.id = nextId('collection');
      collectionIds.add(collection.id);
      collection.name = collection.name || 'Collection';
      collection.solo = !!collection.solo;
      collection.hidden = !!collection.hidden;
      collection.color = collection.color || '#e8b34b';
    }
    if (!Array.isArray(armature.bones)) armature.bones = [];
    const boneIds = new Set<string>();
    const boneNames = new Set<string>();
    for (const bone of armature.bones) {
      if (!bone.id || boneIds.has(bone.id)) bone.id = nextId('bone');
      boneIds.add(bone.id);
      let name = typeof bone.name === 'string' && bone.name ? bone.name : 'Bone';
      if (boneNames.has(name)) {
        let suffix = 1;
        while (boneNames.has(`${name}.${String(suffix).padStart(3, '0')}`)) suffix++;
        name = `${name}.${String(suffix).padStart(3, '0')}`;
      }
      bone.name = name;
      boneNames.add(name);
      bone.head = vec(bone.head, [0, 0, 0]);
      bone.tail = vec(bone.tail, add(bone.head, [0, 0, 1]));
      bone.roll = num(bone.roll, 0);
      bone.envelopeDistance = clamp(num(bone.envelopeDistance, 0.25), 0, 100);
      bone.envelopeHeadRadius = clamp(num(bone.envelopeHeadRadius, 0.1), 0, 100);
      bone.envelopeTailRadius = clamp(num(bone.envelopeTailRadius, 0.05), 0, 100);
      bone.bboneSegments = Math.round(clamp(num(bone.bboneSegments, 1), 1, 32));
      bone.bboneEasing = clamp(num(bone.bboneEasing, 0), -1, 1);
      bone.inheritScale = bone.inheritScale !== false;
      bone.inheritRotation = bone.inheritRotation !== false;
      bone.localLocation = bone.localLocation !== false;
      bone.connected = !!bone.connected;
      bone.deform = bone.deform !== false;
      bone.collections = Array.isArray(bone.collections)
        ? bone.collections.filter((id) => collectionIds.has(id))
        : [];
      bone.customShapeScale = clamp(num(bone.customShapeScale, 1), 0.001, 1000);
      bone.customShapeWireframe = !!bone.customShapeWireframe;
      bone.pose = normalizePose(bone.pose);
      if (!Array.isArray(bone.constraints)) bone.constraints = [];
      bone.constraints = bone.constraints.filter((c) => BONE_CONSTRAINT_TYPES.includes(c.type));
      for (const constraint of bone.constraints) {
        if (!constraint.id) constraint.id = nextId('constraint');
        constraint.influence = clamp(num(constraint.influence, 1), 0, 1);
        constraint.chainCount = Math.round(clamp(num(constraint.chainCount, 0), 0, 1024));
        constraint.iterations = Math.round(clamp(num(constraint.iterations, 500), 1, 10000));
      }
    }
    // Parent repair: unknown/self/cyclic parents detach.
    const byId = new Map(armature.bones.map((bone) => [bone.id, bone]));
    for (const bone of armature.bones) {
      if (!bone.parentId || bone.parentId === bone.id || !byId.has(bone.parentId)) {
        delete bone.parentId;
        bone.connected = false;
        continue;
      }
      const seen = new Set([bone.id]);
      let cursor: BlenderBone | undefined = bone;
      while (cursor?.parentId) {
        if (seen.has(cursor.parentId)) {
          delete bone.parentId;
          bone.connected = false;
          break;
        }
        seen.add(cursor.parentId);
        cursor = byId.get(cursor.parentId);
      }
      if (bone.connected && bone.parentId) {
        const parent = byId.get(bone.parentId);
        if (parent) bone.head = [...parent.tail];
      }
    }
    if (!Array.isArray(armature.poseLibrary)) armature.poseLibrary = [];
    for (const asset of armature.poseLibrary) {
      if (!asset.id) asset.id = nextId('pose');
      asset.name = asset.name || 'Pose';
      const transforms: Record<string, BlenderPoseTransform> = {};
      for (const [boneId, pose] of Object.entries(asset.transforms ?? {})) {
        if (boneIds.has(boneId)) transforms[boneId] = normalizePose(pose);
      }
      asset.transforms = transforms;
    }
    if (!Array.isArray(armature.skinBindings)) armature.skinBindings = [];
    armature.skinBindings = armature.skinBindings.filter(
      (binding) => binding.objectId && SKIN_MODES.includes(binding.mode),
    );
  }
  return document.armatures;
}

export const boneById = (armature: BlenderArmature, id?: string) =>
  armature.bones.find((bone) => bone.id === id);
export const boneByName = (armature: BlenderArmature, name: string) =>
  armature.bones.find((bone) => bone.name === name);
export const childrenOf = (armature: BlenderArmature, id: string) =>
  armature.bones.filter((bone) => bone.parentId === id);

export function boneHierarchy(armature: BlenderArmature, boneId: string): string[] {
  const out: string[] = [];
  const walk = (id: string) => {
    out.push(id);
    for (const child of childrenOf(armature, id)) walk(child.id);
  };
  if (boneById(armature, boneId)) walk(boneId);
  return out;
}

export const mirrorBoneName = (name: string): string => {
  const swaps: Array<[RegExp, string]> = [
    [/\.L$/, '.R'],
    [/\.R$/, '.L'],
    [/_L$/, '_R'],
    [/_R$/, '_L'],
    [/\.l$/, '.r'],
    [/\.r$/, '.l'],
    [/Left/, 'Right'],
    [/Right/, 'Left'],
    [/left/, 'right'],
    [/right/, 'left'],
  ];
  for (const [pattern, replacement] of swaps) {
    if (pattern.test(name)) return name.replace(pattern, replacement);
  }
  return name;
};

export function selectMirrorBones(armature: BlenderArmature, boneIds: string[]): string[] {
  const out = new Set<string>();
  for (const id of boneIds) {
    const bone = boneById(armature, id);
    if (!bone) continue;
    const mirror = boneByName(armature, mirrorBoneName(bone.name));
    if (mirror) out.add(mirror.id);
  }
  return [...out];
}

export function selectCollectionBones(armature: BlenderArmature, collectionId: string): string[] {
  return armature.bones.filter((bone) => bone.collections.includes(collectionId)).map((b) => b.id);
}

/** Posed head/tail per bone via FK parent chain. Rest mode (or a
 * bone with no pose) returns rest transforms. */
export function evaluateArmature(armature: BlenderArmature) {
  const posed = new Map<string, { head: Vec3; tail: Vec3; rotation: Vec3; scale: Vec3 }>();
  const warnings: string[] = [];
  const resolve = (
    bone: BlenderBone,
    depth: number,
  ): { head: Vec3; tail: Vec3; rotation: Vec3; scale: Vec3 } => {
    const cached = posed.get(bone.id);
    if (cached) return cached;
    if (depth > 512) throw new Error('Bone hierarchy too deep');
    const parent = bone.parentId ? boneById(armature, bone.parentId) : undefined;
    const rest = {
      head: bone.head,
      tail: bone.tail,
      rotation: [0, 0, 0] as Vec3,
      scale: [1, 1, 1] as Vec3,
    };
    if (armature.posePosition === 'rest') {
      posed.set(bone.id, rest);
      return rest;
    }
    let baseHead = bone.head;
    let parentRotation: Vec3 = [0, 0, 0];
    let parentScale: Vec3 = [1, 1, 1];
    if (parent) {
      const parentPosed = resolve(parent, depth + 1);
      // Child head rides the parent's posed frame around parent head.
      const offset = sub(bone.head, parent.head);
      const scaled: Vec3 = [
        offset[0] * (bone.inheritScale ? parentPosed.scale[0] : 1),
        offset[1] * (bone.inheritScale ? parentPosed.scale[1] : 1),
        offset[2] * (bone.inheritScale ? parentPosed.scale[2] : 1),
      ];
      baseHead = add(
        parentPosed.head,
        bone.inheritRotation ? rotateEuler(scaled, parentPosed.rotation) : scaled,
      );
      if (bone.inheritRotation) parentRotation = parentPosed.rotation;
      if (bone.inheritScale) parentScale = parentPosed.scale;
    }
    const rotation = add(parentRotation, bone.pose.rotation);
    const scale: Vec3 = [
      parentScale[0] * bone.pose.scale[0],
      parentScale[1] * bone.pose.scale[1],
      parentScale[2] * bone.pose.scale[2],
    ];
    const head = add(baseHead, rotateEuler(bone.pose.location, parentRotation));
    const direction = sub(bone.tail, bone.head);
    const scaledDirection: Vec3 = [
      direction[0] * scale[0],
      direction[1] * scale[1],
      direction[2] * scale[2],
    ];
    const tail = add(head, rotateEuler(scaledDirection, rotation));
    const result = { head, tail, rotation, scale };
    posed.set(bone.id, result);
    return result;
  };
  for (const bone of armature.bones) {
    resolve(bone, 0);
    if (length(sub(bone.tail, bone.head)) < 1e-6)
      warnings.push(`Bone ${bone.name} has zero length`);
    const parent = bone.parentId ? boneById(armature, bone.parentId) : undefined;
    if (parent && !bone.connected && length(sub(bone.head, parent.tail)) > 1e-4) {
      warnings.push(`Bone ${bone.name} is disconnected from parent ${parent.name}`);
    }
    for (const constraint of bone.constraints) {
      if (ARMATURE_CATALOGUE.unsolvedConstraints.includes(constraint.type)) {
        warnings.push(`${constraint.type} on ${bone.name} is modelled, not solved yet`);
      }
    }
  }
  return {
    armatureId: armature.id,
    posePosition: armature.posePosition,
    bones: armature.bones.map((bone) => {
      const result = posed.get(bone.id);
      return {
        id: bone.id,
        name: bone.name,
        parentId: bone.parentId ?? null,
        deform: bone.deform,
        restHead: bone.head,
        restTail: bone.tail,
        head: result?.head ?? bone.head,
        tail: result?.tail ?? bone.tail,
        rotation: result?.rotation ?? [0, 0, 0],
      };
    }),
    warnings,
  };
}

export function distanceToSegment(point: Vec3, a: Vec3, b: Vec3): number {
  const ab = sub(b, a);
  const denom = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  const t =
    denom === 0
      ? 0
      : clamp(
          ((point[0] - a[0]) * ab[0] + (point[1] - a[1]) * ab[1] + (point[2] - a[2]) * ab[2]) /
            denom,
          0,
          1,
        );
  return length(sub(point, add(a, scaleVec(ab, t))));
}

/** Skin weights per deform bone for the given vertices. */
export function computeSkinWeights(
  armature: BlenderArmature,
  vertices: Vec3[],
  mode: BlenderSkinMode,
): Record<string, number[]> {
  const deformBones = armature.bones.filter((bone) => bone.deform);
  const weights: Record<string, number[]> = {};
  for (const bone of deformBones) weights[bone.name] = vertices.map(() => 0);
  if (mode === 'empty' || deformBones.length === 0) return weights;
  vertices.forEach((vertex, index) => {
    const raw = deformBones.map((bone) => {
      const distance = distanceToSegment(vertex, bone.head, bone.tail);
      if (mode === 'envelope') {
        const reach =
          bone.envelopeDistance + Math.max(bone.envelopeHeadRadius, bone.envelopeTailRadius);
        return distance >= reach ? 0 : (1 - distance / reach) ** 2;
      }
      return 1 / (distance * distance + 0.001);
    });
    // Keep the strongest four influences, then normalise.
    const ranked = raw
      .map((value, boneIndex) => ({ value, boneIndex }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 4)
      .filter((entry) => entry.value > 0);
    const total = ranked.reduce((sum, entry) => sum + entry.value, 0);
    if (total <= 0) return;
    for (const entry of ranked) {
      const bone = deformBones[entry.boneIndex];
      if (bone) {
        const column = weights[bone.name];
        if (column) column[index] = entry.value / total;
      }
    }
  });
  return weights;
}

/** Linear-blend skinning: deform vertices by posed bones. */
export function deformVertices(
  armature: BlenderArmature,
  vertices: Vec3[],
  weights: Record<string, number[]>,
): Vec3[] {
  const evaluation = evaluateArmature(armature);
  const posedByName = new Map(evaluation.bones.map((bone) => [bone.name, bone]));
  return vertices.map((vertex, index) => {
    let total = 0;
    let result: Vec3 = [0, 0, 0];
    for (const [name, column] of Object.entries(weights)) {
      const weight = column[index] ?? 0;
      const bone = posedByName.get(name);
      if (!bone || weight <= 0) continue;
      // Rotate the vertex around the rest head, then move to posed head.
      const local = sub(vertex, bone.restHead);
      const moved = add(bone.head, rotateEuler(local, bone.rotation as Vec3));
      result = add(result, scaleVec(moved, weight));
      total += weight;
    }
    if (total <= 0) return vertex;
    return scaleVec(result, 1 / total);
  });
}

/** Motion paths: posed head of each bone across pose-library assets. */
export function motionPaths(armature: BlenderArmature) {
  return armature.bones.map((bone) => ({
    boneId: bone.id,
    name: bone.name,
    points: armature.poseLibrary.map((asset) => {
      const clone: BlenderArmature = structuredClone(armature);
      for (const cloneBone of clone.bones) {
        cloneBone.pose = asset.transforms[cloneBone.id] ?? identityPose();
      }
      clone.posePosition = 'pose';
      const evaluated = evaluateArmature(clone).bones.find((entry) => entry.id === bone.id);
      return evaluated?.head ?? bone.head;
    }),
  }));
}

export type ArmatureOperator =
  | 'addArmature'
  | 'removeArmature'
  | 'addBone'
  | 'extrudeBone'
  | 'subdivideBone'
  | 'duplicateBone'
  | 'deleteBone'
  | 'dissolveBone'
  | 'separateBones'
  | 'updateBone'
  | 'addCollection'
  | 'assignCollection'
  | 'updateCollection'
  | 'setPose'
  | 'clearPose'
  | 'pastePoseFlipped'
  | 'savePoseAsset'
  | 'applyPoseAsset'
  | 'applyPoseAsRest'
  | 'autoNameLR'
  | 'flipNames'
  | 'symmetrize'
  | 'addConstraint'
  | 'removeConstraint'
  | 'updateConstraint'
  | 'skin'
  | 'weightTool'
  | 'updateArmature';

export interface ArmatureOperatorOptions {
  armatureId?: string | undefined;
  boneId?: string | undefined;
  boneIds?: string[] | undefined;
  objectId?: string | undefined;
  name?: string | undefined;
  collectionId?: string | undefined;
  constraintId?: string | undefined;
  constraintType?: BlenderBoneConstraintType | undefined;
  poseAssetId?: string | undefined;
  blend?: number | undefined;
  mode?: BlenderSkinMode | undefined;
  tool?: string | undefined;
  amount?: number | undefined;
  bone?: PartialUndefined<BlenderBone> | undefined;
  pose?: PartialUndefined<BlenderPoseTransform> | undefined;
  armature?: PartialUndefined<BlenderArmature> | undefined;
  collection?:
    | {
        name?: string | undefined;
        solo?: boolean | undefined;
        hidden?: boolean | undefined;
        color?: string | undefined;
      }
    | undefined;
  constraint?:
    | {
        influence?: number | undefined;
        chainCount?: number | undefined;
        iterations?: number | undefined;
        targetObjectId?: string | undefined;
        targetBone?: string | undefined;
      }
    | undefined;
}

export function requireArmature(document: BlenderSceneDocument, id?: string): BlenderArmature {
  const armatures = normalizeArmatures(document);
  const armature = id ? armatures.find((entry) => entry.id === id) : armatures[0];
  if (!armature) throw new Error('No armature');
  return armature;
}
export function requireBone(armature: BlenderArmature, id?: string): BlenderBone {
  const bone = boneById(armature, id) ?? armature.bones[0];
  if (!bone) throw new Error('No bone');
  return bone;
}

export function uniqueBoneName(armature: BlenderArmature, base: string): string {
  if (!boneByName(armature, base)) return base;
  let suffix = 1;
  while (boneByName(armature, `${base}.${String(suffix).padStart(3, '0')}`)) suffix++;
  return `${base}.${String(suffix).padStart(3, '0')}`;
}

export function meshOf(document: BlenderSceneDocument, objectId?: string) {
  const object = document.objects.find((entry) => entry.id === objectId);
  if (!object?.mesh) throw new Error('Skinning needs a mesh object');
  return object;
}

export function ensurePaint(object: ReturnType<typeof meshOf>) {
  if (!object.mesh) throw new Error('Skinning needs a mesh object');
  if (!object.mesh.paint) object.mesh.paint = { vertexGroups: [], palettes: [] };
  return object.mesh.paint;
}
