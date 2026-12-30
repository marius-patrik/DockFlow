import type { BlenderObject, BlenderSceneDocument, Vec3 } from '@/lib/blender/scene-types';
import type { SculptDab } from '@/lib/blender/sculpt';

export type GizmoMode = 'translate' | 'rotate' | 'scale';

export type EditSelectMode = 'vertex' | 'edge' | 'face';

export interface EditSelection {
  vertices: number[];
  edges: string[];
  faces: number[];
}

export interface BlenderViewportProps {
  document: BlenderSceneDocument;
  selectedId: string | null;
  gizmoMode: GizmoMode;
  editMode: boolean;
  editSelectMode: EditSelectMode;
  editSelection: EditSelection;
  onSelect: (id: string | null) => void;
  onEditSelect: (selection: EditSelection) => void;
  /** Knife tool (K): clicks place cut points instead of selecting. */
  knifeActive?: boolean;
  knifePoints?: Vec3[];
  onKnifePoint?: (point: Vec3, viewDirection: Vec3) => void;
  /** Sculpt mode (slice 14): drag captures a stroke on the selected
   * mesh instead of orbiting/selecting; ring shows brush radius. */
  sculptActive?: boolean;
  sculptRadius?: number;
  /** Weight paint (slice 17): render the selected mesh with the
   * Blender weight colour ramp for this vertex group. */
  paintWeightGroup?: string | null;
  /** Frame at which particle systems evaluate in the viewport. */
  particleFrame?: number;
  onSculptStroke?: (points: SculptDab[]) => void;
  /** Alt-drag in sculpt mode (slice 18): lasso polygon in object
   * space + view normal, for lasso mask/hide. */
  onSculptLasso?: (polygon: Vec3[], normal: Vec3) => void;
  onTransform: (id: string, transform: BlenderObject['transform']) => void;
  onRendererKind: (kind: 'webgpu' | 'webgl') => void;
}

export const FACE_SET_TINTS: Vec3[] = [
  [1, 1, 1],
  [1, 0.55, 0.55],
  [0.55, 1, 0.55],
  [0.55, 0.55, 1],
  [1, 1, 0.55],
  [1, 0.55, 1],
  [0.55, 1, 1],
  [1, 0.8, 0.55],
];
