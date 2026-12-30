import type { NetClassRuleParams, Schematic } from './schematic';

export interface SwappablePinGroup {
  electricalType: string;
  pins: Array<{ number: string; effectiveNumber: string; name: string }>;
}

export interface PinSwapResult {
  schematic: Schematic;
  swapped: boolean;
  message: string;
  pinSwaps: Record<string, string>;
}

export interface AutoPlaceResult {
  schematic: Schematic;
  placed: Array<{ uuid: string; unit: number; x: number; y: number }>;
  message: string;
}

export interface DirectiveInput {
  x: number;
  y: number;
  netClass: string;
  ruleParams?: NetClassRuleParams | undefined;
  angle?: number | undefined;
}

export interface NetClassAssignment {
  net: string;
  netClass: string | null;
  ruleParams: NetClassRuleParams;
  directiveUuids: string[];
  conflicts: string[];
}

export const SPICE_DIRECTIVES = new Set([
  'tran',
  'ac',
  'dc',
  'op',
  'model',
  'subckt',
  'ends',
  'param',
  'ic',
  'nodeset',
  'save',
  'probe',
  'options',
  'temp',
  'step',
  'mc',
  'noise',
  'tf',
  'pz',
  'sens',
  'four',
  'disto',
  'lib',
  'include',
  'end',
  'global',
  'func',
  'meas',
  'measure',
]);

export type SchematicTextKind = 'spice' | 'netclass' | 'text';

export interface DirectiveInventory {
  netClassDirectives: Array<{
    uuid: string;
    netClass: string;
    net: string | null;
    ruleParams: NetClassRuleParams;
    x: number;
    y: number;
  }>;
  spiceDirectives: Array<{ uuid: string; text: string; x: number; y: number }>;
  plainTexts: Array<{ uuid: string; text: string; x: number; y: number }>;
}
