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
export { applySlotOperator } from './apply-slot-operator';
export { assignFacesToSlot } from './assign-faces-to-slot';
export { defaultMaterial } from './default-material';
export { defaultPrincipled } from './default-principled';
export { hexToLinear } from './hex-to-linear';
export { linearToHex } from './linear-to-hex';
export { materialLibrary } from './material-library';
export { materialPreviewSvg } from './material-preview-svg';
export { materialStatistics } from './material-statistics';
export { materialToGltf } from './material-to-gltf';
export { materialViewportParams } from './material-viewport-params';
export { normalizeMaterial } from './normalize-material';
export { normalizeMaterials } from './normalize-materials';
export { normalizePrincipled } from './normalize-principled';
export { selectFacesBySlot } from './select-faces-by-slot';
export { uniqueMaterialName } from './unique-material-name';
