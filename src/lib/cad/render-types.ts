/**
 * Render & animation model (Fusion parity §15): render scenes persist
 * with the design, separate from the design viewport; storyboards hold
 * timed actions over components/camera/joints. Pure types shared by
 * panel, server renderer and agents via `cad.render*`/`cad.animation*`.
 */

export type CadRenderEnvironmentId =
  'studio' | 'outdoor' | 'workshop' | 'sunset' | 'dark-room' | 'white-room' | 'custom';

export interface CadRenderScene {
  id: string;
  name: string;
  environmentId: CadRenderEnvironmentId;
  /** Custom environment image (data URL) sampled server-side. */
  customEnvironmentImage?: string;
  customEnvironmentName?: string;
  /** Environment rotation around Z, degrees. */
  environmentRotation: number;
  /** Exposure multiplier (1 = neutral). */
  exposure: number;
  backgroundVisible: boolean;
  ground: {
    enabled: boolean;
    shadowCatcher: boolean;
    reflections: boolean;
    /** Ground plane Z offset below the model bbox minimum, mm. */
    offsetMm: number;
  };
  camera: {
    azimuthDeg: number;
    elevationDeg: number;
    /** Distance as a multiple of the model bounding-sphere radius. */
    distanceScale: number;
    focalLengthMm: number;
    /** Depth of field: focus distance as multiple of camera distance. */
    focusScale: number;
    /** Aperture f-number; >= 16 renders effectively sharp. */
    aperture: number;
  };
  resolution: { preset: string; width: number; height: number };
  transparentBackground: boolean;
  /** Supersampling factor 1..3 (progressive quality). */
  samples: number;
}

export interface CadRenderGalleryEntry {
  id: string;
  name: string;
  sceneName: string;
  width: number;
  height: number;
  createdAt: string;
  /** PNG data URL (bounded; oversized renders keep metadata only). */
  dataUrl?: string;
}

export type CadAnimationActionKind = 'transform' | 'explode' | 'camera' | 'visibility' | 'joint';

export type CadAnimationEasing = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'smooth';

export interface CadAnimationAction {
  id: string;
  name: string;
  kind: CadAnimationActionKind;
  startSec: number;
  durationSec: number;
  easing: CadAnimationEasing;
  /** Component instance id (transform/visibility); empty = whole model. */
  targetId?: string;
  fromTranslation?: [number, number, number];
  toTranslation?: [number, number, number];
  fromRotation?: [number, number, number];
  toRotation?: [number, number, number];
  /** Explode factor range (0 = assembled, 1 = full explode). */
  fromFactor?: number;
  toFactor?: number;
  fromOpacity?: number;
  toOpacity?: number;
  jointId?: string;
  fromJointValues?: [number, number, number];
  toJointValues?: [number, number, number];
  fromCamera?: { azimuthDeg: number; elevationDeg: number; distanceScale: number };
  toCamera?: { azimuthDeg: number; elevationDeg: number; distanceScale: number };
}

export interface CadStoryboard {
  id: string;
  name: string;
  kind: 'assembly' | 'exploded' | 'presentation';
  durationSec: number;
  fps: number;
  trailLines: boolean;
  actions: CadAnimationAction[];
}
