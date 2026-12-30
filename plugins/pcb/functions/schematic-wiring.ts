import type { LabelShape, Schematic, SchematicLabel, Wire } from './schematic';

export type RouteMode = 'orthogonal' | 'diagonal45' | 'free';

export type Point = [number, number];

export const EPS = 0.001;

export interface SnapTarget {
  point: Point;
  kind: 'pin' | 'wire-endpoint' | 'wire-segment' | 'label' | 'junction';
  label: string;
  distance: number;
}

export interface AddWireResult {
  schematic: Schematic;
  wire: Wire;
  junctionsAdded: Array<{ x: number; y: number }>;
}

export interface BusNameInfo {
  text: string;
  isBus: boolean;
  members: string[];
  error?: string;
}

export interface PlaceLabelInput {
  text: string;
  x: number;
  y: number;
  kind?: SchematicLabel['kind'];
  shape?: LabelShape;
  angle?: number;
  justify?: SchematicLabel['justify'];
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  /** Rotate with the wire direction under the point when no angle given. */
  autoplace?: boolean;
}

export interface NetAtPoint {
  name: string;
  pins: Array<{ reference: string; pin: string }>;
  labels: string[];
  wireUuids: string[];
  labelUuids: string[];
  color?: string;
}
