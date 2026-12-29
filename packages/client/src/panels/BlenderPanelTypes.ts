import type { PointCloudPreset } from '@/lib/blender/evaluate-point-cloud';
import type { SurfacePreset } from '@/lib/blender/evaluate-surface';
import type { VolumePreset } from '@/lib/blender/evaluate-volume';
import type {
  BlenderSceneDocument,
  EmptyDisplayType,
  LightType,
  MetaballElementType,
  PrimitiveKind,
} from '@/lib/blender/scene-types';

/** Shared callback contracts between BlenderPanel and its extracted
 * toolbar / properties sections. */
export type BlenderRunOperator = (
  fn: () => Promise<{ scene: { document: BlenderSceneDocument; updatedAt: string } }>,
) => Promise<void>;

export type BlenderApplyScene = (scene: {
  document: BlenderSceneDocument;
  updatedAt: string;
}) => void;

export type BlenderAddObject = (
  kind:
    | 'primitive'
    | 'curve'
    | 'surface'
    | 'metaball'
    | 'text'
    | 'lattice'
    | 'camera'
    | 'light'
    | 'empty'
    | 'speaker'
    | 'volume'
    | 'pointCloud',
  primitive?: PrimitiveKind,
  curvePreset?: 'bezier' | 'circle' | 'nurbs' | 'poly',
  metaballPreset?: MetaballElementType,
  surfacePreset?: SurfacePreset,
  lightPreset?: LightType,
  emptyPreset?: EmptyDisplayType,
  volumePreset?: VolumePreset,
  pointCloudPreset?: PointCloudPreset,
) => void;
