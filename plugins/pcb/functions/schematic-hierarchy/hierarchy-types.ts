import type { Schematic, SheetInstance } from '../schematic';

export interface SheetTreeNode {
  /** Instance path, e.g. `/` root, `/<sheetUuid>` child. */
  path: string;
  name: string;
  file: string;
  page: string;
  depth: number;
  sheetUuid: string | null;
  pinCount: number;
  labelCount: number;
  symbolCount: number;
  /** Same file instantiated more than once in the project. */
  reused: boolean;
  missing: boolean;
  children: SheetTreeNode[];
}

export interface AddSheetInput {
  name: string;
  file?: string | undefined;
  x?: number | undefined;
  y?: number | undefined;
  width?: number | undefined;
  height?: number | undefined;
  page?: string | undefined;
  /** Attach this document as the subsheet; absent creates an empty one. */
  document?: Schematic | undefined;
}

export interface ProjectNet {
  name: string;
  pins: Array<{ reference: string; pin: string; path: string; sheet: string }>;
  labels: Array<{ text: string; kind: string; path: string; sheet: string }>;
}

export interface FlatSheet {
  path: string;
  name: string;
  file: string;
  page: string;
  sheet: Schematic;
  parentPath: string | null;
  instance: SheetInstance | null;
}

export interface HierarchyIssue {
  severity: 'error' | 'warning';
  rule: string;
  message: string;
  sheet: string;
}
