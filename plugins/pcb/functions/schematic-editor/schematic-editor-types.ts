import type { Schematic } from '../schematic';

export type SchematicItemKind = 'symbol' | 'wire' | 'label' | 'junction' | 'noConnect';

export const SCHEMATIC_ITEM_KINDS: SchematicItemKind[] = [
  'symbol',
  'wire',
  'label',
  'junction',
  'noConnect',
];

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface SchematicItem {
  uuid: string;
  kind: SchematicItemKind;
  label: string;
  bounds: Bounds;
  centre: [number, number];
}

export interface FindHit {
  uuid: string;
  kind: SchematicItemKind | 'net';
  label: string;
  matchedField: string;
  matchedValue: string;
  x: number;
  y: number;
  score: number;
}

export interface ReplaceResult {
  schematic: Schematic;
  count: number;
  changedUuids: string[];
}

export type PointTransform = (x: number, y: number) => [number, number];

export interface CopyResult {
  schematic: Schematic;
  newUuids: string[];
}

export type AlignMode = 'left' | 'centreX' | 'right' | 'top' | 'centreY' | 'bottom';

export interface InspectorRow {
  key: string;
  label: string;
  value: string;
  editable: boolean;
  kind: 'text' | 'number' | 'boolean' | 'select';
  options?: string[];
}

export interface InspectorEditResult {
  schematic: Schematic;
  applied: boolean;
  message: string;
}
