import type { BlenderBone, BlenderSceneDocument, Vec3 } from '../scene-types';
import { add } from './add';
import { applyWeightTool } from './apply-weight-tool';
import {
  ARMATURE_DISPLAYS,
  type ArmatureOperator,
  type ArmatureOperatorOptions,
} from './armature-catalogue';
import { boneById } from './bone-by-id';
import { boneByName } from './bone-by-name';
import { boneHierarchy } from './bone-hierarchy';
import { childrenOf } from './children-of';
import { clamp } from './clamp';
import { computeSkinWeights } from './compute-skin-weights';
import { defaultArmature } from './default-armature';
import { defaultBone } from './default-bone';
import { ensurePaint } from './ensure-paint';
import { evaluateArmature } from './evaluate-armature';
import { identityPose } from './identity-pose';
import { length } from './length';
import { lerpVec } from './lerp-vec';
import { meshOf } from './mesh-of';
import { mirrorBoneName } from './mirror-bone-name';
import { nextId } from './next-id';
import { normalizeArmatures } from './normalize-armatures';
import { normalizePose } from './normalize-pose';
import { requireArmature } from './require-armature';
import { requireBone } from './require-bone';
import { sub } from './sub';
import { uniqueBoneName } from './unique-bone-name';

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
