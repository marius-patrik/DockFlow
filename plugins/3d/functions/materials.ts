import type { BlenderMaterial, BlenderPrincipledBsdf } from './scene-types';

export const BLEND_MODES = ['opaque', 'alphaClip', 'alphaBlend', 'alphaHashed'] as const;

export const SHADOW_MODES = ['opaque', 'alphaClip', 'alphaBlend', 'none'] as const;

export const DISPLACEMENT = ['bump', 'displacement', 'both'] as const;

export const PREVIEWS = ['sphere', 'cube', 'hair', 'cloth'] as const;

export interface MaterialLibraryEntry {
  name: string;
  category: string;
  principled: Partial<BlenderPrincipledBsdf>;
  blendMode?: BlenderMaterial['blendMode'];
  preview?: BlenderMaterial['preview'];
}

export type MaterialOperator =
  'duplicate' | 'delete' | 'purgeUnused' | 'makeSingleUser' | 'toggleFakeUser';

export interface MaterialStatistics {
  materialCount: number;
  slotCount: number;
  assignedFaces: number;
  materials: Array<{
    id: string;
    name: string;
    users: number;
    slots: number;
    faces: number;
    fakeUser: boolean;
  }>;
}

export type MaterialSlotOperator =
  | 'add'
  | 'remove'
  | 'setActive'
  | 'assignMaterial'
  | 'moveUp'
  | 'moveDown'
  | 'copyFromObject'
  | 'linkFromObject';
