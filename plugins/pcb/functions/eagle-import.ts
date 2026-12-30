import type { FootprintDef } from './footprint-file';
import type { PinElectricalType, SymbolDef } from './symbol-library';

/* ------------------------------------------------------------------ */
export interface XmlNode {
  tag: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
}

export const EAGLE_PIN_LENGTH: Record<string, number> = {
  point: 0,
  short: 2.54,
  middle: 5.08,
  long: 7.62,
};

export const EAGLE_PIN_TYPE: Record<string, PinElectricalType> = {
  in: 'input',
  out: 'output',
  io: 'bidirectional',
  oc: 'open_collector',
  hiz: 'tri_state',
  pas: 'passive',
  pwr: 'power_in',
  sup: 'power_out',
  nc: 'no_connect',
};

export interface EagleLibrary {
  symbols: Map<string, SymbolDef>;
  footprints: Map<string, FootprintDef>;
  /** deviceset name → gate name → symbol libId, and device → package + connects */
  devicesets: Map<
    string,
    {
      prefix: string;
      gates: Map<string, { symbol: string; x: number; y: number }>;
      devices: Map<
        string,
        { packageName: string; connects: Array<{ gate: string; pin: string; pad: string }> }
      >;
    }
  >;
}

export const EAGLE_BOARD_LAYERS: Record<number, string> = {
  1: 'F.Cu',
  2: 'In1.Cu',
  15: 'In2.Cu',
  16: 'B.Cu',
  20: 'Edge.Cuts',
  21: 'F.SilkS',
  22: 'B.SilkS',
  25: 'F.SilkS',
  26: 'B.SilkS',
  27: 'F.SilkS',
  28: 'B.SilkS',
  29: 'F.Mask',
  30: 'B.Mask',
  31: 'F.Paste',
  32: 'B.Paste',
  39: 'F.CrtYd',
  40: 'B.CrtYd',
  51: 'F.Fab',
  52: 'B.Fab',
};
