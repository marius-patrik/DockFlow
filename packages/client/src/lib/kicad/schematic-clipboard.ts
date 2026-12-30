import type { PlacedSymbol, Schematic, SchematicLabel, Wire } from './schematic';
import type { SymbolDef } from './symbol-library';

export const CLIPBOARD_FORMAT = 'dockflow.kicad.schematic-clipboard';

export const CLIPBOARD_VERSION = 1;

export const MAX_CLIPBOARD_TEXT = 4 * 1024 * 1024;

export const MAX_ITEMS = 10000;

export interface ClipboardCounts {
  symbols: number;
  wires: number;
  labels: number;
  junctions: number;
  noConnects: number;
  total: number;
}

export interface SchematicClipboard {
  format: typeof CLIPBOARD_FORMAT;
  version: typeof CLIPBOARD_VERSION;
  /** Selection bounds centre in source sheet mm; paste `at` lands here. */
  origin: [number, number];
  symbols: PlacedSymbol[];
  wires: Wire[];
  labels: SchematicLabel[];
  junctions: Array<{ uuid: string; x: number; y: number }>;
  noConnects: Array<{ uuid: string; x: number; y: number }>;
  /** Embedded definitions for copied libIds, for cross-project paste. */
  symbolDefs: SymbolDef[];
}

export const LABEL_KINDS = [
  'label',
  'global_label',
  'hierarchical_label',
  'netclass_flag',
] as const;

export const LABEL_SHAPES = ['input', 'output', 'bidirectional', 'tri_state', 'passive'] as const;

export type PasteAnnotation = 'keep' | 'reannotate';

export interface PasteResult {
  schematic: Schematic;
  newUuids: string[];
  counts: ClipboardCounts;
  /** Source reference -> pasted reference, per distinct source package. */
  referenceMap: Record<string, string>;
  warnings: string[];
}

export interface DragResult {
  schematic: Schematic;
  stretchedWireUuids: string[];
  followed: { junctions: number; labels: number; noConnects: number };
}
