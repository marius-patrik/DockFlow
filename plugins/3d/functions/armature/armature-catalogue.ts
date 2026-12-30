import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import type {
  BlenderArmature,
  BlenderBone,
  BlenderBoneConstraintType,
  BlenderPoseTransform,
  BlenderSkinMode,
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
