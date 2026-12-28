/** Rigging & armature engine (slice 30, §12): edit-mode bone
 * operators, collections, pose mode + library, naming/symmetrize,
 * bone constraints, skinning weights and FK pose evaluation with
 * linear-blend skinning. Pure and shared by the server evaluation
 * (authoritative) and the panel echo. Contract:
 * docs/plans/blender-armature.md. */

/** Split into declaration parts under ./armature/ so no single file is a god-file. */
export {
  ARMATURE_DISPLAYS,
  BONE_CONSTRAINT_TYPES,
  SKIN_MODES,
  ARMATURE_CATALOGUE,
  rotateEuler,
  identityPose,
  defaultBone,
  defaultArmature,
  normalizeArmatures,
  boneHierarchy,
  mirrorBoneName,
  selectMirrorBones,
  selectCollectionBones,
  evaluateArmature,
  computeSkinWeights,
  deformVertices,
  motionPaths,
} from './armature/part-01';
export type { ArmatureOperator, ArmatureOperatorOptions } from './armature/part-01';
export { applyArmatureOperator } from './armature/part-02';
