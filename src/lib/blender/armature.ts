import type {
  BlenderArmature,
  BlenderBone,
  BlenderBoneConstraintType,
  BlenderPoseTransform,
  BlenderSceneDocument,
  BlenderSkinMode,
  Vec3,
} from './scene-types';

/** Rigging & armature engine (slice 30, §12): edit-mode bone
 * operators, collections, pose mode + library, naming/symmetrize,
 * bone constraints, skinning weights and FK pose evaluation with
 * linear-blend skinning. Pure and shared by the server evaluation
 * (authoritative) and the panel echo. Contract:
 * docs/plans/blender-armature.md. */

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

const clamp = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
const num = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const vec = (value: unknown, fallback: Vec3): Vec3 =>
  Array.isArray(value) && value.length === 3
    ? [num(value[0], fallback[0]), num(value[1], fallback[1]), num(value[2], fallback[2])]
    : [...fallback];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scaleVec = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpVec = (a: Vec3, b: Vec3, t: number): Vec3 => [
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
const nextId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${counter++}`;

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

function normalizePose(raw: unknown): BlenderPoseTransform {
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

const boneById = (armature: BlenderArmature, id?: string) =>
  armature.bones.find((bone) => bone.id === id);
const boneByName = (armature: BlenderArmature, name: string) =>
  armature.bones.find((bone) => bone.name === name);
const childrenOf = (armature: BlenderArmature, id: string) =>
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

function distanceToSegment(point: Vec3, a: Vec3, b: Vec3): number {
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
  bone?: Partial<BlenderBone> | undefined;
  pose?: Partial<BlenderPoseTransform> | undefined;
  armature?: Partial<BlenderArmature> | undefined;
  collection?: { name?: string; solo?: boolean; hidden?: boolean; color?: string } | undefined;
  constraint?:
    | {
        influence?: number;
        chainCount?: number;
        iterations?: number;
        targetObjectId?: string;
        targetBone?: string;
      }
    | undefined;
}

function requireArmature(document: BlenderSceneDocument, id?: string): BlenderArmature {
  const armatures = normalizeArmatures(document);
  const armature = id ? armatures.find((entry) => entry.id === id) : armatures[0];
  if (!armature) throw new Error('No armature');
  return armature;
}
function requireBone(armature: BlenderArmature, id?: string): BlenderBone {
  const bone = boneById(armature, id) ?? armature.bones[0];
  if (!bone) throw new Error('No bone');
  return bone;
}

function uniqueBoneName(armature: BlenderArmature, base: string): string {
  if (!boneByName(armature, base)) return base;
  let suffix = 1;
  while (boneByName(armature, `${base}.${String(suffix).padStart(3, '0')}`)) suffix++;
  return `${base}.${String(suffix).padStart(3, '0')}`;
}

function meshOf(document: BlenderSceneDocument, objectId?: string) {
  const object = document.objects.find((entry) => entry.id === objectId);
  if (!object?.mesh) throw new Error('Skinning needs a mesh object');
  return object;
}

function ensurePaint(object: ReturnType<typeof meshOf>) {
  if (!object.mesh) throw new Error('Skinning needs a mesh object');
  if (!object.mesh.paint) object.mesh.paint = { vertexGroups: [], palettes: [] };
  return object.mesh.paint;
}

function applyWeightTool(
  document: BlenderSceneDocument,
  armature: BlenderArmature,
  options: ArmatureOperatorOptions,
): string {
  const object = meshOf(document, options.objectId ?? armature.skinBindings[0]?.objectId);
  const paint = ensurePaint(object);
  const vertexCount = object.mesh?.vertices.length ?? 0;
  const tool = options.tool ?? 'normalizeAll';
  const amount = options.amount ?? 0.01;
  const deformNames = armature.bones.filter((bone) => bone.deform).map((bone) => bone.name);
  if (tool === 'fixDeformBones') {
    paint.vertexGroups = paint.vertexGroups.filter(
      (group) => deformNames.includes(group.name) || group.locked,
    );
    for (const name of deformNames) {
      if (!paint.vertexGroups.some((group) => group.name === name)) {
        paint.vertexGroups.push({ name, weights: Array(vertexCount).fill(0) });
      }
    }
  } else if (tool === 'removeUnused') {
    paint.vertexGroups = paint.vertexGroups.filter(
      (group) => group.locked || group.weights.some((weight) => weight > 0),
    );
  } else if (tool === 'sortByHierarchy') {
    const order = new Map(armature.bones.map((bone, index) => [bone.name, index]));
    paint.vertexGroups.sort((a, b) => (order.get(a.name) ?? 9999) - (order.get(b.name) ?? 9999));
  } else if (tool === 'mirrorWeights') {
    const vertices = object.mesh?.vertices ?? [];
    for (const group of paint.vertexGroups) {
      if (group.locked) continue;
      const mirrorName = mirrorBoneName(group.name);
      const target =
        paint.vertexGroups.find((entry) => entry.name === mirrorName) ??
        (mirrorName !== group.name
          ? (paint.vertexGroups.push({ name: mirrorName, weights: Array(vertexCount).fill(0) }),
            paint.vertexGroups[paint.vertexGroups.length - 1])
          : group);
      if (!target || target.locked) continue;
      const source = [...group.weights];
      vertices.forEach((vertex, index) => {
        const mirrored: Vec3 = [-vertex[0], vertex[1], vertex[2]];
        let best = -1;
        let bestDistance = Number.POSITIVE_INFINITY;
        vertices.forEach((candidate, candidateIndex) => {
          const distance = length(sub(candidate, mirrored));
          if (distance < bestDistance) {
            bestDistance = distance;
            best = candidateIndex;
          }
        });
        if (best >= 0) target.weights[best] = source[index] ?? 0;
      });
    }
  } else {
    for (const group of paint.vertexGroups) {
      if (group.locked) continue;
      group.weights = group.weights.map((weight) => {
        if (tool === 'clean') return weight < amount ? 0 : weight;
        if (tool === 'quantize') return amount > 0 ? Math.round(weight / amount) * amount : weight;
        if (tool === 'level') return clamp(weight + amount, 0, 1);
        return weight;
      });
    }
    if (tool === 'normalizeAll' || tool === 'limitTotal' || tool === 'clean') {
      const limit =
        tool === 'limitTotal' ? Math.max(1, Math.round(amount)) : Number.POSITIVE_INFINITY;
      for (let index = 0; index < vertexCount; index++) {
        const entries = paint.vertexGroups
          .filter((group) => !group.locked)
          .map((group) => ({ group, weight: group.weights[index] ?? 0 }))
          .sort((a, b) => b.weight - a.weight);
        entries.forEach((entry, rank) => {
          if (rank >= limit) entry.group.weights[index] = 0;
        });
        const total = entries.reduce((sum, entry) => sum + (entry.group.weights[index] ?? 0), 0);
        if (total > 0) {
          for (const entry of entries)
            entry.group.weights[index] = (entry.group.weights[index] ?? 0) / total;
        }
      }
    }
  }
  return `Weight tool ${tool} applied to ${object.name}`;
}

export function applyArmatureOperator(
  document: BlenderSceneDocument,
  operator: ArmatureOperator,
  options: ArmatureOperatorOptions = {},
): { message: string; evaluation?: ReturnType<typeof evaluateArmature> } {
  const armatures = normalizeArmatures(document);
  if (operator === 'addArmature') {
    const armature = defaultArmature(options.objectId);
    if (options.name) armature.name = options.name;
    armatures.push(armature);
    return { message: `Armature ${armature.name} added`, evaluation: evaluateArmature(armature) };
  }
  const armature = requireArmature(document, options.armatureId);
  let message = 'Done';
  switch (operator) {
    case 'removeArmature': {
      document.armatures = armatures.filter((entry) => entry.id !== armature.id);
      message = `Armature ${armature.name} removed`;
      break;
    }
    case 'updateArmature': {
      const patch = options.armature ?? {};
      if (patch.name) armature.name = patch.name;
      if (patch.displayType && ARMATURE_DISPLAYS.includes(patch.displayType))
        armature.displayType = patch.displayType;
      if (patch.posePosition) armature.posePosition = patch.posePosition;
      for (const key of ['showNames', 'showAxes', 'inFront', 'fadeUnselected'] as const) {
        if (patch[key] !== undefined) armature[key] = !!patch[key];
      }
      message = 'Armature updated';
      break;
    }
    case 'addBone': {
      const parent = options.boneId ? requireBone(armature, options.boneId) : undefined;
      const head = parent ? parent.tail : ([0, 0, 0] as Vec3);
      const bone = defaultBone(
        uniqueBoneName(armature, options.name ?? 'Bone'),
        [...head],
        add(head, [0, 0, 1]),
      );
      if (parent) {
        bone.parentId = parent.id;
        bone.connected = true;
      }
      armature.bones.push(bone);
      message = `Bone ${bone.name} added`;
      break;
    }
    case 'extrudeBone': {
      const parent = requireBone(armature, options.boneId);
      const direction = sub(parent.tail, parent.head);
      const bone = defaultBone(
        uniqueBoneName(armature, `${parent.name}.001`),
        [...parent.tail],
        add(parent.tail, length(direction) > 0 ? direction : [0, 0, 1]),
      );
      bone.parentId = parent.id;
      bone.connected = true;
      armature.bones.push(bone);
      message = `Extruded ${bone.name} from ${parent.name}`;
      break;
    }
    case 'subdivideBone': {
      const bone = requireBone(armature, options.boneId);
      const cuts = Math.max(1, Math.min(16, Math.round(options.amount ?? 1)));
      let previous = bone;
      const originalTail = bone.tail;
      const children = childrenOf(armature, bone.id);
      for (let cut = 1; cut <= cuts; cut++) {
        const t = cut / (cuts + 1);
        const point = lerpVec(bone.head, originalTail, t);
        previous.tail = point;
        const segment = defaultBone(
          uniqueBoneName(armature, `${bone.name}.${cut}`),
          [...point],
          [...originalTail],
        );
        segment.parentId = previous.id;
        segment.connected = true;
        segment.deform = bone.deform;
        armature.bones.push(segment);
        previous = segment;
      }
      for (const child of children) child.parentId = previous.id;
      message = `${bone.name} subdivided into ${cuts + 1}`;
      break;
    }
    case 'duplicateBone': {
      const source = requireBone(armature, options.boneId);
      const ids = boneHierarchy(armature, source.id);
      const idMap = new Map<string, string>();
      for (const id of ids) {
        const original = boneById(armature, id);
        if (!original) continue;
        const copy: BlenderBone = structuredClone(original);
        copy.id = nextId('bone');
        copy.name = uniqueBoneName(armature, `${original.name}.001`);
        copy.head = add(copy.head, [0.5, 0, 0]);
        copy.tail = add(copy.tail, [0.5, 0, 0]);
        copy.connected = false;
        idMap.set(id, copy.id);
        armature.bones.push(copy);
      }
      for (const id of ids) {
        const copy = boneById(armature, idMap.get(id));
        const original = boneById(armature, id);
        if (copy && original?.parentId && idMap.has(original.parentId)) {
          copy.parentId = idMap.get(original.parentId);
        } else if (copy) {
          delete copy.parentId;
        }
      }
      message = `Duplicated ${source.name} hierarchy (${ids.length} bones)`;
      break;
    }
    case 'deleteBone': {
      const bone = requireBone(armature, options.boneId);
      const ids = new Set(boneHierarchy(armature, bone.id));
      armature.bones = armature.bones.filter((entry) => !ids.has(entry.id));
      message = `Deleted ${bone.name} and ${ids.size - 1} descendants`;
      break;
    }
    case 'dissolveBone': {
      const bone = requireBone(armature, options.boneId);
      for (const child of childrenOf(armature, bone.id)) {
        if (bone.parentId) child.parentId = bone.parentId;
        else delete child.parentId;
        child.connected = false;
      }
      armature.bones = armature.bones.filter((entry) => entry.id !== bone.id);
      message = `Dissolved ${bone.name}, children reparented`;
      break;
    }
    case 'separateBones': {
      const ids = new Set(
        options.boneIds?.length ? options.boneIds : [requireBone(armature, options.boneId).id],
      );
      const moving = armature.bones.filter((bone) => ids.has(bone.id));
      if (!moving.length) throw new Error('No bones to separate');
      armature.bones = armature.bones.filter((bone) => !ids.has(bone.id));
      const separated = defaultArmature(armature.objectId);
      separated.name = options.name ?? `${armature.name}.001`;
      separated.bones = moving.map((bone) => {
        const copy = structuredClone(bone);
        if (copy.parentId && !ids.has(copy.parentId)) {
          delete copy.parentId;
          copy.connected = false;
        }
        return copy;
      });
      armatures.push(separated);
      message = `Separated ${moving.length} bones into ${separated.name}`;
      break;
    }
    case 'updateBone': {
      const bone = requireBone(armature, options.boneId);
      const patch = options.bone ?? {};
      Object.assign(bone, patch, { id: bone.id });
      message = `Bone ${bone.name} updated`;
      break;
    }
    case 'addCollection': {
      const collection = {
        id: nextId('collection'),
        name: options.name ?? 'Collection',
        solo: false,
        hidden: false,
        color: '#4b9be8',
      };
      armature.collections.push(collection);
      message = `Collection ${collection.name} added`;
      break;
    }
    case 'assignCollection': {
      const bone = requireBone(armature, options.boneId);
      const collectionId = options.collectionId ?? armature.collections[0]?.id;
      if (!collectionId) throw new Error('No collection');
      bone.collections = bone.collections.includes(collectionId)
        ? bone.collections.filter((id) => id !== collectionId)
        : [...bone.collections, collectionId];
      message = `${bone.name} collection membership toggled`;
      break;
    }
    case 'updateCollection': {
      const collection =
        armature.collections.find((entry) => entry.id === options.collectionId) ??
        armature.collections[0];
      if (!collection) throw new Error('No collection');
      Object.assign(collection, options.collection ?? {}, { id: collection.id });
      message = `Collection ${collection.name} updated`;
      break;
    }
    case 'setPose': {
      const bone = requireBone(armature, options.boneId);
      bone.pose = normalizePose({ ...bone.pose, ...(options.pose ?? {}) });
      message = `Pose set on ${bone.name}`;
      break;
    }
    case 'clearPose': {
      const targets = options.boneId ? [requireBone(armature, options.boneId)] : armature.bones;
      const part = options.tool ?? 'all';
      for (const bone of targets) {
        if (part === 'all' || part === 'location') bone.pose.location = [0, 0, 0];
        if (part === 'all' || part === 'rotation') bone.pose.rotation = [0, 0, 0];
        if (part === 'all' || part === 'scale') bone.pose.scale = [1, 1, 1];
      }
      message = `Pose cleared (${part})`;
      break;
    }
    case 'pastePoseFlipped': {
      const source = new Map(armature.bones.map((bone) => [bone.name, structuredClone(bone.pose)]));
      for (const bone of armature.bones) {
        const mirrored = source.get(mirrorBoneName(bone.name));
        if (!mirrored) continue;
        bone.pose = {
          location: [-mirrored.location[0], mirrored.location[1], mirrored.location[2]],
          rotation: [mirrored.rotation[0], -mirrored.rotation[1], -mirrored.rotation[2]],
          scale: mirrored.scale,
        };
      }
      message = 'Pose pasted flipped';
      break;
    }
    case 'savePoseAsset': {
      const asset = {
        id: nextId('pose'),
        name: options.name ?? `Pose ${armature.poseLibrary.length + 1}`,
        transforms: Object.fromEntries(
          armature.bones.map((bone) => [bone.id, structuredClone(bone.pose)]),
        ),
      };
      armature.poseLibrary.push(asset);
      message = `Pose asset ${asset.name} saved`;
      break;
    }
    case 'applyPoseAsset': {
      const asset =
        armature.poseLibrary.find((entry) => entry.id === options.poseAssetId) ??
        armature.poseLibrary[0];
      if (!asset) throw new Error('No pose asset');
      const blend = clamp(options.blend ?? 1, 0, 1);
      for (const bone of armature.bones) {
        const target = asset.transforms[bone.id] ?? identityPose();
        bone.pose = {
          location: lerpVec(bone.pose.location, target.location, blend),
          rotation: lerpVec(bone.pose.rotation, target.rotation, blend),
          scale: lerpVec(bone.pose.scale, target.scale, blend),
        };
      }
      message = `Pose asset ${asset.name} applied at ${Math.round(blend * 100)}%`;
      break;
    }
    case 'applyPoseAsRest': {
      const evaluation = evaluateArmature({ ...armature, posePosition: 'pose' });
      for (const bone of armature.bones) {
        const posed = evaluation.bones.find((entry) => entry.id === bone.id);
        if (posed) {
          bone.head = posed.head;
          bone.tail = posed.tail;
        }
        bone.pose = identityPose();
      }
      message = 'Pose applied as rest pose';
      break;
    }
    case 'autoNameLR': {
      for (const bone of armature.bones) {
        const base = bone.name.replace(/[._][LlRr]$/, '');
        if (Math.abs(bone.head[0]) < 1e-6) continue;
        bone.name = uniqueBoneName(armature, `${base}.${bone.head[0] > 0 ? 'L' : 'R'}`);
      }
      message = 'Bones auto-named L/R';
      break;
    }
    case 'flipNames': {
      for (const bone of armature.bones) bone.name = mirrorBoneName(bone.name);
      message = 'Bone names flipped';
      break;
    }
    case 'symmetrize': {
      const sources = armature.bones.filter(
        (bone) => Math.abs(bone.head[0]) > 1e-6 || Math.abs(bone.tail[0]) > 1e-6,
      );
      for (const source of sources) {
        const mirrorName = mirrorBoneName(source.name);
        if (mirrorName === source.name) continue;
        let target = boneByName(armature, mirrorName);
        if (!target) {
          target = structuredClone(source);
          target.id = nextId('bone');
          target.name = mirrorName;
          armature.bones.push(target);
        }
        target.head = [-source.head[0], source.head[1], source.head[2]];
        target.tail = [-source.tail[0], source.tail[1], source.tail[2]];
        target.roll = -source.roll;
        target.deform = source.deform;
        const mirrorParent = source.parentId ? boneById(armature, source.parentId) : undefined;
        const parentTarget = mirrorParent
          ? boneByName(armature, mirrorBoneName(mirrorParent.name))
          : undefined;
        if (parentTarget && parentTarget.id !== target.id) target.parentId = parentTarget.id;
        else if (
          source.parentId &&
          mirrorParent &&
          mirrorBoneName(mirrorParent.name) === mirrorParent.name
        ) {
          target.parentId = source.parentId;
        }
      }
      message = 'Armature symmetrized across X';
      break;
    }
    case 'addConstraint': {
      const bone = requireBone(armature, options.boneId);
      const type = options.constraintType ?? 'ik';
      bone.constraints.push({
        id: nextId('constraint'),
        type,
        influence: 1,
        chainCount: type === 'ik' ? 0 : 0,
        iterations: 500,
        ...(options.constraint?.targetObjectId
          ? { targetObjectId: options.constraint.targetObjectId }
          : {}),
        ...(options.constraint?.targetBone ? { targetBone: options.constraint.targetBone } : {}),
      });
      message = `${type} constraint added to ${bone.name}`;
      break;
    }
    case 'removeConstraint': {
      const bone = requireBone(armature, options.boneId);
      bone.constraints = bone.constraints.filter((entry) => entry.id !== options.constraintId);
      message = `Constraint removed from ${bone.name}`;
      break;
    }
    case 'updateConstraint': {
      const bone = requireBone(armature, options.boneId);
      const constraint =
        bone.constraints.find((entry) => entry.id === options.constraintId) ?? bone.constraints[0];
      if (!constraint) throw new Error('No constraint');
      Object.assign(constraint, options.constraint ?? {}, { id: constraint.id });
      message = `Constraint on ${bone.name} updated`;
      break;
    }
    case 'skin': {
      const object = meshOf(document, options.objectId);
      const mode = options.mode ?? 'automatic';
      const weights = computeSkinWeights(armature, object.mesh?.vertices ?? [], mode);
      const paint = ensurePaint(object);
      for (const [name, column] of Object.entries(weights)) {
        const existing = paint.vertexGroups.find((group) => group.name === name);
        if (existing && !existing.locked) existing.weights = column;
        else if (!existing) paint.vertexGroups.push({ name, weights: column });
      }
      armature.skinBindings = [
        ...armature.skinBindings.filter((binding) => binding.objectId !== object.id),
        { objectId: object.id, mode },
      ];
      message = `${object.name} skinned (${mode} weights)`;
      break;
    }
    case 'weightTool': {
      message = applyWeightTool(document, armature, options);
      break;
    }
    default:
      throw new Error(`Unknown armature operator ${operator}`);
  }
  normalizeArmatures(document);
  const current = document.armatures?.find((entry) => entry.id === armature.id);
  return { message, ...(current ? { evaluation: evaluateArmature(current) } : {}) };
}
