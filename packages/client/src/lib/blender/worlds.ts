import type { PartialUndefined } from '../omit-undefined';
import type { BlenderWorldMist, Vec3 } from './scene-types';
import type { ShaderNodeOperator, ShaderNodeOperatorOptions } from './shader-nodes';

export interface WorldEvaluation {
  worldId: string | null;
  name: string | null;
  /** Background colour before strength (linear RGB). */
  color: Vec3;
  strength: number;
  /** color × strength — what the camera/ray receives. */
  radiance: Vec3;
  volumeColor: Vec3;
  volumeDensity: number;
  mistFactor: number;
  nodeCount: number;
}

export interface LightEvaluation {
  objectId: string;
  useNodes: boolean;
  /** Effective light colour, #rrggbb. */
  color: string;
  colorLinear: Vec3;
  /** Effective energy: base energy × node strength. */
  energy: number;
  nodeStrength: number;
  nodeCount: number;
}

export type WorldOperator =
  | 'create'
  | 'duplicate'
  | 'rename'
  | 'delete'
  | 'setActive'
  | 'toggleFakeUser'
  | 'purgeUnused'
  | 'update'
  | 'treeOperator'
  | 'resetTree';

export interface WorldOperatorOptions {
  worldId?: string | undefined;
  name?: string | undefined;
  color?: Vec3 | undefined;
  strength?: number | undefined;
  useNodes?: boolean | undefined;
  mist?: PartialUndefined<BlenderWorldMist> | undefined;
  treeOperator?: ShaderNodeOperator | undefined;
  treeOptions?: ShaderNodeOperatorOptions | undefined;
}
