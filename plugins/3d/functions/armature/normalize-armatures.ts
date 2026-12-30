import type {
  BlenderArmature,
  BlenderBone,
  BlenderPoseTransform,
  BlenderSceneDocument,
} from '../scene-types';
import { add } from './add';
import { ARMATURE_DISPLAYS, BONE_CONSTRAINT_TYPES, SKIN_MODES } from './armature-catalogue';
import { clamp } from './clamp';
import { nextId } from './next-id';
import { normalizePose } from './normalize-pose';
import { num } from './num';
import { vec } from './vec';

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
