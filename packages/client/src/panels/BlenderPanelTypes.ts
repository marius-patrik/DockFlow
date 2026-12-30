import type { PointCloudPreset } from '@dockflow/plugin-3d/functions/evaluate-point-cloud';
import type { SurfacePreset } from '@dockflow/plugin-3d/functions/evaluate-surface';
import type { VolumePreset } from '@dockflow/plugin-3d/functions/evaluate-volume';
import type {
  BlenderSceneDocument,
  EmptyDisplayType,
  LightType,
  MetaballElementType,
  PrimitiveKind,
} from '@dockflow/plugin-3d/functions/scene-types';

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
