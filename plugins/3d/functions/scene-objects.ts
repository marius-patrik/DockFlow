export const HEX = /^#[0-9a-fA-F]{6}$/;

export interface SceneObjectStatistics {
  kind: 'empty' | 'light' | 'camera' | 'speaker';
  /** Camera horizontal/vertical FOV in degrees (perspective). */
  fieldOfViewDegrees?: { horizontal: number; vertical: number };
  /** Light illuminance at 1 m / 5 m on axis. */
  illuminanceAt1m?: number;
  illuminanceAt5m?: number;
  /** Speaker gain at 1 m / 5 m on axis. */
  gainAt1m?: number;
  gainAt5m?: number;
  /** Empty helper segment count. */
  helperSegments?: number;
}
export { cameraFieldOfView } from './camera-field-of-view';
export { cameraFrustumCorners } from './camera-frustum-corners';
export { defaultCamera } from './default-camera';
export { defaultEmpty } from './default-empty';
export { defaultLight } from './default-light';
export { defaultSpeaker } from './default-speaker';
export { emptyHelperSegments } from './empty-helper-segments';
export { lightHelperSegments } from './light-helper-segments';
export { lightIlluminanceAt } from './light-illuminance-at';
export { normalizeCamera } from './normalize-camera';
export { normalizeEmpty } from './normalize-empty';
export { normalizeLight } from './normalize-light';
export { normalizeSpeaker } from './normalize-speaker';
export { speakerGainAt } from './speaker-gain-at';
export { spotConeFactor } from './spot-cone-factor';
