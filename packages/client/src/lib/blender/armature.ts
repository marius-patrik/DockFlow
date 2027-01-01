/** Rigging & armature engine (slice 30, §12): edit-mode bone
 * operators, collections, pose mode + library, naming/symmetrize,
 * bone constraints, skinning weights and FK pose evaluation with
 * linear-blend skinning. Pure and shared by the server evaluation
 * (authoritative) and the panel echo. Contract:
 * .agents/requirements/blender-armature.md. */

export type {
  ArmatureOperator,
  ArmatureOperatorOptions,
} from '@dockflow/plugin-3d/functions/armature/part-01';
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
  mirrorBoneName,
  motionPaths,
  normalizeArmatures,
  SKIN_MODES,
  selectCollectionBones,
  selectMirrorBones,
} from '@dockflow/plugin-3d/functions/armature/part-01';
export { applyArmatureOperator } from '@dockflow/plugin-3d/functions/armature/part-02';
