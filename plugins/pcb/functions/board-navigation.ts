export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export type BoardItemKind = 'footprint' | 'pad' | 'track' | 'via' | 'zone' | 'graphic' | 'text';

export const BOARD_ITEM_KINDS: BoardItemKind[] = [
  'footprint',
  'pad',
  'track',
  'via',
  'zone',
  'graphic',
  'text',
];

export interface BoardItem {
  uuid: string;
  kind: BoardItemKind;
  label: string;
  layer: string;
  netId?: number | undefined;
  bounds: Bounds;
  centre: [number, number];
}

export interface SelectionFilter {
  kinds: BoardItemKind[];
  layers: string[];
}

export interface FindHit {
  kind: 'footprint' | 'net' | 'text' | 'zone';
  label: string;
  detail: string;
  uuid?: string | undefined;
  netId?: number | undefined;
  centre: [number, number];
  bounds: Bounds;
  rank: number;
}

export interface SnapResult {
  point: [number, number];
  snappedTo: string | null;
}

export interface Measurement {
  from: SnapResult;
  to: SnapResult;
  distance: number;
  dx: number;
  dy: number;
  angleDeg: number;
}

export interface NetInspection {
  netId: number;
  name: string;
  pads: string[];
  trackCount: number;
  trackLengthMm: number;
  lengthByLayer: Record<string, number>;
  viaCount: number;
  zoneCount: number;
  bounds: Bounds | null;
}

export interface NetLength {
  netId: number;
  name: string;
  totalMm: number;
  byLayer: Record<string, number>;
  byWidth: Record<string, number>;
}

export interface BoardVisibility {
  ratsnest: boolean;
  zoneFill: boolean;
  footprintText: boolean;
}
