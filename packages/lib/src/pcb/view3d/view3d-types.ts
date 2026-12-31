import type { ModelMesh, Vec3 } from '@dockflow/lib/pcb/model-mesh';

export interface SceneBox {
  id: string;
  kind:
    | 'substrate'
    | 'copper'
    | 'silk'
    | 'paste'
    | 'component'
    | 'placeholder'
    | 'via'
    | 'model'
    | 'enclosure';
  /** Centre in mm; z = 0 is the board top surface, board extends to -thickness. */
  center: Vec3;
  size: Vec3;
  /** Rotation about z in degrees (footprint angle). */
  angle: number;
  colour: string;
  reference?: string | undefined;
  layer?: string | undefined;
  side?: 'top' | 'bottom' | undefined;
  /** Placed triangulated geometry for kind model/enclosure (world mm). */
  mesh?: ModelMesh | undefined;
  opacity?: number | undefined;
}

export interface View3dOptions {
  maskColour?: string | undefined;
  finish?: 'hasl' | 'enig' | 'osp' | undefined;
  showCopper?: boolean | undefined;
  showSilk?: boolean | undefined;
  showPaste?: boolean | undefined;
  showComponents?: boolean | undefined;
  showBoard?: boolean | undefined;
  /** 0 = assembled, 1 = fully exploded along z. */
  explode?: number | undefined;
  /** Per-reference model overrides (offset/rotation/scale/height). */
  models?:
    | Record<
        string,
        {
          height?: number | undefined;
          offset?: Vec3 | undefined;
          rotation?: Vec3 | undefined;
          scale?: Vec3 | undefined;
          missing?: boolean | undefined;
        }
      >
    | undefined;
  /** Parsed STEP/VRML meshes per reference (slice 41); replaces the box. */
  modelMeshes?: Record<string, ModelMesh[]> | undefined;
  /** Enclosure reference overlay (slice 41), transparent by default. */
  enclosure?:
    | { meshes: ModelMesh[]; opacity?: number | undefined; offset?: Vec3 | undefined }
    | undefined;
}

/** Presentation settings (slice 41): lighting, background, render mode. */
export interface View3dPresentation {
  /** fast = flat shaded; quality = high-quality shaded + shadow/AO approx. */
  mode: 'fast' | 'quality';
  lightAzimuth: number;
  lightElevation: number;
  lightIntensity: number;
  ambient: number;
  shadows: boolean;
  reflections: boolean;
  background: string;
  backgroundGradient: string | null;
  axes: boolean;
  boundingBoxes: boolean;
}

export const DEFAULT_PRESENTATION: View3dPresentation = {
  mode: 'quality',
  lightAzimuth: -35,
  lightElevation: 55,
  lightIntensity: 1,
  ambient: 0.35,
  shadows: true,
  reflections: true,
  background: '#101014',
  backgroundGradient: '#1c1c22',
  axes: false,
  boundingBoxes: false,
};

export interface BoardScene {
  boxes: SceneBox[];
  outline: Array<[number, number]>;
  bounds: { min: Vec3; max: Vec3 };
  thickness: number;
  maskColour: string;
  finishColour: string;
}

export const FINISH_COLOURS = { hasl: '#c0c4cc', enig: '#d4af37', osp: '#b87333' } as const;

export const MASK_COLOURS: Record<string, string> = {
  green: '#14532d',
  red: '#7f1d1d',
  blue: '#1e3a8a',
  black: '#171717',
  white: '#e5e5e5',
  purple: '#4c1d95',
  yellow: '#a16207',
};

export interface Collision {
  a: string;
  b: string;
  /** AABB overlap depth in mm (min axis). */
  overlap: number;
  clearance: number;
}

export interface ExportStepOptions extends View3dOptions {
  includeComponents?: boolean | undefined;
  /** When set, only these references are exported as components. */
  onlyReferences?: string[] | undefined;
  excludeReferences?: string[] | undefined;
  projectName?: string | undefined;
}

export const PRESET_VIEWS = {
  top: { azimuth: 0, elevation: 90 },
  bottom: { azimuth: 0, elevation: -90 },
  iso: { azimuth: -35, elevation: 35 },
  front: { azimuth: 0, elevation: 0 },
  side: { azimuth: 90, elevation: 0 },
  back: { azimuth: 180, elevation: 20 },
} as const;

export type PresetView = keyof typeof PRESET_VIEWS;
