/**
 * Schematic annotation, expanded ERC and netlist export (slice 5).
 * Pure functions over the schematic model: the panel, the server API
 * (auto-MCP) and tests all call the same code.
 */
import {
  compileNets,
  duplicateReferences,
  type ErcMarker,
  type PlacedSymbol,
  placedPins,
  type Schematic,
  symbolDefFor,
} from './schematic';
import { symbolUnitCount } from './symbol-library';

export interface AnnotateOptions {
  /** Annotate every symbol, or only these uuids. */
  scope?: 'all' | 'selected' | undefined;
  selectedUuids?: string[] | undefined;
  /** Numbering order across the sheet. */
  order?: 'x-then-y' | 'y-then-x' | undefined;
  /** Keep valid existing references, or renumber everything in scope. */
  existing?: 'keep' | 'reset' | undefined;
  /** Reuse numbers freed by deletions instead of appending after the max. */
  fillGaps?: boolean | undefined;
}

export interface AnnotationChange {
  uuid: string;
  from: string;
  to: string;
}

export const REFERENCE_PATTERN = /^([A-Za-z#]+)(\d+)?(\?)?$/;

export type ErcSeverity = 'error' | 'warning' | 'ignore';

export interface ErcOptions {
  /** Per-rule severity override; `ignore` suppresses the rule. */
  severities?: Record<string, ErcSeverity> | undefined;
  /** Excluded markers, matched by rule + reference (or rule + message). */
  exclusions?:
    | Array<{
        rule: string;
        reference?: string | undefined;
        message?: string | undefined;
        comment?: string | undefined;
      }>
    | undefined;
  /** Sheet grid for the off-grid check, mm. */
  gridMm?: number | undefined;
  /** Pin-conflict overrides keyed `typeA|typeB` (sorted pair). */
  pinConflicts?: Record<string, 'error' | 'warning' | 'ok'> | undefined;
}

/** KiCad pin-conflict matrix (error pairs), keyed by electrical type. */
export const PIN_CONFLICTS: Record<string, string[]> = {
  output: ['output', 'power_out', 'open_collector', 'open_emitter'],
  power_out: ['output', 'power_out', 'open_collector', 'open_emitter'],
  open_collector: ['output', 'power_out'],
  open_emitter: ['output', 'power_out'],
  bidirectional: [],
  tri_state: ['output', 'power_out'],
};

export const DRIVERS = new Set(['output', 'power_out', 'bidirectional', 'tri_state', 'passive']);

export const NEEDS_DRIVER = new Set(['input', 'power_in']);

export type NetlistFormat = 'kicad' | 'cadstar' | 'orcadpcb2' | 'pads' | 'spice';
