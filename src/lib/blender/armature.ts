/** Rigging & armature engine (slice 30, §12): edit-mode bone
 * operators, collections, pose mode + library, naming/symmetrize,
 * bone constraints, skinning weights and FK pose evaluation with
 * linear-blend skinning. Pure and shared by the server evaluation
 * (authoritative) and the panel echo. Contract:
 * docs/plans/blender-armature.md. */

export type { ArmatureOperator, ArmatureOperatorOptions } from './armature/part-01';
/** Split into declaration parts under ./armature/ so no single file is a god-file. */
export {
  ARMATURE_CATALOGUE,
  ARMATURE_DISPLAYS,
  BONE_CONSTRAINT_TYPES,
  boneHierarchy,
  computeSkinWeights,
  defaultArmature,
  defaultBone,
  deformVertices,
  evaluateArmature,
  identityPose,
  mirrorBoneName,
  motionPaths,
  normalizeArmatures,
  rotateEuler,
  SKIN_MODES,
  selectCollectionBones,
  selectMirrorBones,
} from './armature/part-01';
export { applyArmatureOperator } from './armature/part-02';
