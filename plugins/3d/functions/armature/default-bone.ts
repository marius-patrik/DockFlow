import type { BlenderBone, Vec3 } from '../scene-types';
import { identityPose } from './identity-pose';
import { nextId } from './next-id';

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
