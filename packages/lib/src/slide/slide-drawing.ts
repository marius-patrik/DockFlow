import type { SlideShape } from './slide-model';
import { type GalleryShape, SHAPE_GALLERY_BASIC } from './slide-shape-gallery-basic';
import { SHAPE_GALLERY_EXTENDED } from './slide-shape-gallery-extended';

export { type GalleryShape, SHAPE_CATEGORIES } from './slide-shape-gallery-basic';

/** Drawing (slice 8, §2.5 Home): shape gallery, quick styles, fill /
 * outline / effects projection, align / distribute / rotate / group.
 * Pure and shared by the panel, server procedures and smoke tests. */

export const SHAPE_GALLERY: GalleryShape[] = [...SHAPE_GALLERY_BASIC, ...SHAPE_GALLERY_EXTENDED];

// --- Quick Styles -----------------------------------------------------------

export interface QuickStyle {
  id: string;
  label: string;
}

export const QUICK_STYLES: QuickStyle[] = [
  { id: 'accent-filled', label: 'Coloured Fill — Accent' },
  { id: 'accent-outline', label: 'Coloured Outline — Accent' },
  { id: 'accent-light', label: 'Light Fill, Accent Outline' },
  { id: 'dark-filled', label: 'Coloured Fill — Dark' },
  { id: 'gradient', label: 'Gradient Fill — Accent' },
  { id: 'gradient-dark', label: 'Gradient Fill — Dark' },
  { id: 'shadow', label: 'Fill with Shadow' },
  { id: 'glow', label: 'Fill with Glow' },
  { id: 'bevel', label: 'Bevelled Fill' },
  { id: 'reflection', label: 'Fill with Reflection' },
  { id: 'soft', label: 'Soft Edges' },
  { id: 'intense', label: 'Intense Effect — Accent' },
];

export const EFFECT_PRESETS: Array<{ id: string; label: string; patch: Partial<SlideShape> }> = [
  {
    id: '',
    label: 'None',
    patch: {
      shapeShadow: false,
      shapeReflection: false,
      shapeGlow: false,
      shapeSoftEdges: false,
      shapeBevel: false,
      shapeRotation3d: 0,
      shapeRotation3dY: 0,
    },
  },
  { id: 'shadow', label: 'Shadow', patch: { shapeShadow: true } },
  { id: 'reflection', label: 'Reflection', patch: { shapeReflection: true } },
  { id: 'glow', label: 'Glow', patch: { shapeGlow: true } },
  { id: 'soft-edges', label: 'Soft Edges', patch: { shapeSoftEdges: true } },
  { id: 'bevel', label: 'Bevel', patch: { shapeBevel: true } },
  {
    id: 'perspective',
    label: '3-D Rotation: Perspective',
    patch: { shapeRotation3d: 12, shapeRotation3dY: -18 },
  },
  {
    id: 'isometric',
    label: '3-D Rotation: Isometric',
    patch: { shapeRotation3d: 24, shapeRotation3dY: 24 },
  },
  {
    id: 'intense',
    label: 'Intense (shadow + bevel)',
    patch: { shapeShadow: true, shapeBevel: true },
  },
];

// --- Fill / effects projection ----------------------------------------------

export const TEXTURE_PATTERNS: Record<SlideShape['texture'], string> = {
  none: '',
  dots: 'radial-gradient(circle, rgba(255,255,255,0.45) 1.5px, transparent 1.6px)',
  diagonal: 'repeating-linear-gradient(45deg, rgba(255,255,255,0.35) 0 4px, transparent 4px 10px)',
  grid: 'linear-gradient(rgba(255,255,255,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.35) 1px, transparent 1px)',
  cross:
    'repeating-linear-gradient(45deg, rgba(255,255,255,0.3) 0 3px, transparent 3px 9px), repeating-linear-gradient(-45deg, rgba(255,255,255,0.3) 0 3px, transparent 3px 9px)',
  waves:
    'repeating-radial-gradient(circle at 0 50%, transparent 0 8px, rgba(255,255,255,0.35) 8px 10px)',
};

// --- Arrange: align / distribute / rotate / group ----------------------------

export type AlignRelativeTo = 'slide' | 'selection';

export type RotateMode = 'right90' | 'left90' | 'flipH' | 'flipV';

export interface SelectionPaneRow {
  id: string;
  name: string;
  kind: SlideShape['kind'];
  geometry: string;
  hidden: boolean;
  locked: boolean;
  groupId: string;
}
export { alignShapes } from '../../../packages/client/src/lib/align-shapes';
export { distributeShapes } from '../../../packages/client/src/lib/distribute-shapes';
export { fillCss } from '../../../packages/client/src/lib/fill-css';
export { galleryShape } from '../../../packages/client/src/lib/gallery-shape';
export { groupMemberIds } from '../../../packages/client/src/lib/group-member-ids';
export { groupShapes } from '../../../packages/client/src/lib/group-shapes';
export { makeGalleryShape } from '../../../packages/client/src/lib/make-gallery-shape';
export { moveShapeInZOrder } from '../../../packages/client/src/lib/move-shape-in-z-order';
export { pushRecentShape } from '../../../packages/client/src/lib/push-recent-shape';
export { quickStylePatch } from '../../../packages/client/src/lib/quick-style-patch';
export { rotateShapes } from '../../../packages/client/src/lib/rotate-shapes';
export { searchShapeGallery } from '../../../packages/client/src/lib/search-shape-gallery';
export { selectionPaneRows } from '../../../packages/client/src/lib/selection-pane-rows';
export { shapeEffectCss } from '../../../packages/client/src/lib/shape-effect-css';
export { shapeTransform3d } from '../../../packages/client/src/lib/shape-transform3d';
export { ungroupShapes } from '../../../packages/client/src/lib/ungroup-shapes';
