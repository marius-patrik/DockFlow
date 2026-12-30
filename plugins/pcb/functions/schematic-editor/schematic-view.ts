import type { Schematic } from '../schematic';

export interface NetHighlight {
  netName: string | null;
  symbolUuids: string[];
  wireUuids: string[];
  labelUuids: string[];
  junctionUuids: string[];
}

export interface SchematicView {
  x: number;
  y: number;
  scale: number;
}

export const MIN_SCALE = 0.5;

export const MAX_SCALE = 40;

export interface HistoryStep {
  label: string;
  schematic: Schematic;
}

export interface SchematicHistory {
  steps: HistoryStep[];
  index: number;
}

export const HISTORY_CAP = 100;
