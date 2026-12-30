import type { PlacedSymbol, Schematic, SchematicGraphic, SchematicLabel, Wire } from './schematic';
import type { SymbolDef } from './symbol-library';

export type DesignBlockScope = 'project' | 'account';

export interface DesignBlock {
  id: string;
  name: string;
  description: string;
  scope: DesignBlockScope;
  createdAt: string;
  bounds: { width: number; height: number };
  symbols: PlacedSymbol[];
  wires: Wire[];
  labels: SchematicLabel[];
  junctions: Array<{ uuid: string; x: number; y: number }>;
  noConnects: Array<{ uuid: string; x: number; y: number }>;
  graphics: SchematicGraphic[];
  embeddedSymbols: SymbolDef[];
  /** Template reference → field names a placement may override. */
  instanceFields: Record<string, string[]>;
  previewSvg: string;
}

export interface PlaceDesignBlockResult {
  schematic: Schematic;
  newUuids: string[];
  referenceMap: Record<string, string>;
}

export interface CleanupReport {
  removedWires: string[];
  removedLabels: string[];
  removedJunctions: number;
  removedNoConnects: number;
  removedEmbeddedSymbols: string[];
}

export interface OffGridItem {
  kind: 'symbol' | 'wire' | 'label' | 'junction' | 'noConnect';
  uuid: string;
  label: string;
  x: number;
  y: number;
  snappedX: number;
  snappedY: number;
}
