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
