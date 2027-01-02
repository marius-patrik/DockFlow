/** Rigging & armature engine (slice 30, §12): edit-mode bone
 * operators, collections, pose mode + library, naming/symmetrize,
 * bone constraints, skinning weights and FK pose evaluation with
 * linear-blend skinning. Pure and shared by the server evaluation
 * (authoritative) and the panel echo. Contract:
 * .agents/requirements/blender-armature.md. */

export { applyArmatureOperator } from './armature/apply-armature-operator';
export type {
  ArmatureOperator,
  ArmatureOperatorOptions,
} from './armature/armature-catalogue';
export {
  ARMATURE_CATALOGUE,
  ARMATURE_DISPLAYS,
  BONE_CONSTRAINT_TYPES,
  SKIN_MODES,
} from './armature/armature-catalogue';
export { boneHierarchy } from './armature/bone-hierarchy';
export { computeSkinWeights } from './armature/compute-skin-weights';
export { defaultArmature } from './armature/default-armature';
export { defaultBone } from './armature/default-bone';
export { deformVertices } from './armature/deform-vertices';
export { evaluateArmature } from './armature/evaluate-armature';
export { mirrorBoneName } from './armature/mirror-bone-name';
export { motionPaths } from './armature/motion-paths';
export { normalizeArmatures } from './armature/normalize-armatures';
export { selectCollectionBones } from './armature/select-collection-bones';
export { selectMirrorBones } from './armature/select-mirror-bones';
