import type { ErcMarker, Schematic } from './schematic';

export const PIN_ELECTRICAL_TYPES = [
  'input',
  'output',
  'bidirectional',
  'tri_state',
  'passive',
  'free',
  'unspecified',
  'power_in',
  'power_out',
  'open_collector',
  'open_emitter',
  'no_connect',
] as const;

export type PinConflictVerdict = 'error' | 'warning' | 'ok';

export const SEVERITIES = new Set(['error', 'warning', 'ignore']);

export const VERDICTS = new Set(['error', 'warning', 'ok']);

export interface AnnotateProjectOptions {
  scope?: 'all' | 'selected' | 'sheet' | undefined;
  selectedUuids?: string[] | undefined;
  /** Sheet file for scope 'sheet'; absent = root sheet. */
  sheetFile?: string | undefined;
  order?: 'x-then-y' | 'y-then-x' | undefined;
  /** first-free reuses gaps; by-sheet numbers sheetIndex*100 + sequence. */
  numbering?: 'first-free' | 'by-sheet' | undefined;
  existing?: 'keep' | 'reset' | undefined;
  fillGaps?: boolean | undefined;
}

export interface ProjectAnnotationChange {
  uuid: string;
  from: string;
  to: string;
  sheetPath: string;
  sheetName: string;
}

export interface SheetDocument {
  file: string | null;
  name: string;
  path: string;
  index: number;
  schematic: Schematic;
}

export const REFERENCE_EDIT_PATTERN = /^[A-Za-z][A-Za-z0-9_]*\d+\??$/;

export interface ErcProjectResult {
  markers: ErcMarker[];
  excluded: Array<ErcMarker & { comment: string }>;
  counts: { errors: number; warnings: number; excluded: number };
}
