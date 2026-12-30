import type { BlenderParticleSystem, BlenderParticleType, Vec3 } from '../scene-types';
import type { ParticleEvaluation, ParticleSettingsPatch } from './particle-catalogue';

export type ParticleOperator =
  | 'add'
  | 'remove'
  | 'duplicate'
  | 'copyToSelected'
  | 'rename'
  | 'setType'
  | 'updateSettings'
  | 'setSeed'
  | 'toggleViewport'
  | 'toggleRender'
  | 'bake'
  | 'freeBake'
  | 'groom'
  | 'clearGroom'
  | 'convertToCurves'
  | 'convertToPointCloud';

export interface ParticleOperatorOptions {
  systemId?: string;
  objectId?: string;
  targetObjectIds?: string[];
  name?: string;
  type?: BlenderParticleType;
  seed?: number;
  settings?: ParticleSettingsPatch;
  frame?: number;
  brush?: 'comb' | 'length' | 'puff' | 'cut' | 'smooth';
  amount?: number;
  direction?: Vec3;
  centre?: Vec3;
  radius?: number;
}

export interface ParticleOperatorResult {
  system?: BlenderParticleSystem;
  createdObjectId?: string;
  evaluation?: ParticleEvaluation;
  message: string;
}
