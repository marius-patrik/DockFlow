import type { BlenderArmature } from '../scene-types';
import { defaultBone } from './default-bone';
import { nextId } from './next-id';

export function defaultArmature(objectId?: string): BlenderArmature {
  return {
    id: nextId('armature'),
    name: 'Armature',
    ...(objectId ? { objectId } : {}),
    displayType: 'octahedral',
    showNames: false,
    showAxes: false,
    inFront: false,
    fadeUnselected: false,
    posePosition: 'pose',
    bones: [defaultBone('Bone', [0, 0, 0], [0, 0, 1])],
    collections: [
      { id: nextId('collection'), name: 'Bones', solo: false, hidden: false, color: '#e8b34b' },
    ],
    poseLibrary: [],
    skinBindings: [],
  };
}
