export type PathEditOp =
  | { op: 'move'; index: number; x: number; y: number }
  | { op: 'add'; afterIndex: number; x: number; y: number }
  | { op: 'remove'; index: number }
  | { op: 'reverse' }
  | { op: 'toggleClosed' }
  | { op: 'toggleOriginLocked' };

export interface ShapePlayback {
  visible: boolean;
  dimmed: boolean;
  /** CSS animation shorthand for the currently-running group. */
  animation?: string;
  keyframes: string;
  offsetPath?: string;
}
