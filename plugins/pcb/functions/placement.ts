import type { Board } from './board';

export interface PlacementResult {
  board: Board;
  moved: string[];
  skippedLocked: string[];
  created: string[];
}

export type AlignMode = 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom';

export interface ArrangeGridOptions {
  columns: number;
  pitchX: number;
  pitchY: number;
  originX?: number | undefined;
  originY?: number | undefined;
  order?: 'selection' | 'reference' | undefined;
}

export interface ArrangeCircleOptions {
  radius: number;
  centerX?: number | undefined;
  centerY?: number | undefined;
  startAngle?: number | undefined;
  /** Rotate each footprint to face outward (radial), along the ring (tangent), or keep. */
  orient?: 'keep' | 'radial' | 'tangent' | undefined;
}

export type ArrayOptions =
  | {
      kind: 'linear';
      count: number;
      pitchX: number;
      pitchY: number;
      angleStep?: number | undefined;
    }
  | { kind: 'grid'; rows: number; columns: number; pitchX: number; pitchY: number }
  | {
      kind: 'circular';
      count: number;
      radius: number;
      startAngle?: number | undefined;
      angleStep?: number | undefined;
      orient?: 'keep' | 'radial' | 'tangent' | undefined;
    };

export interface FootprintPosition {
  x?: number | undefined;
  y?: number | undefined;
  angle?: number | undefined;
  layer?: string | undefined;
  locked?: boolean | undefined;
}

export interface ConnectedDragResult extends PlacementResult {
  /** Track endpoints that followed the footprint, in board track order. */
  movedTrackEndpoints: Array<{ trackUuid: string; end: 'start' | 'end' }>;
  /** Connected tracks left behind because they are locked. */
  skippedLockedTracks: string[];
}

/** Endpoint-to-pad-centre coincidence tolerance for a connected track, mm. */
export const CONNECT_EPSILON_MM = 0.001;
