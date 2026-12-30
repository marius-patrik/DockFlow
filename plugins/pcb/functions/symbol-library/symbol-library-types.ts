export type PinElectricalType =
  | 'input'
  | 'output'
  | 'bidirectional'
  | 'tri_state'
  | 'passive'
  | 'free'
  | 'unspecified'
  | 'power_in'
  | 'power_out'
  | 'open_collector'
  | 'open_emitter'
  | 'no_connect';

export interface SymbolPin {
  number: string;
  name: string;
  x: number;
  y: number;
  angle: number; // direction pin points away from body, degrees
  length: number;
  electricalType: PinElectricalType;
  /** 0/absent = common to all units, 1..n = that unit only. */
  unit?: number | undefined;
  /** 1/absent = normal body, 2 = De Morgan alternate body. */
  bodyStyle?: 1 | 2 | undefined;
  /** KiCad pin graphic style (`line`, `inverted`, `clock`, …). */
  graphicStyle?: string | undefined;
  hidden?: boolean | undefined;
  /** Alternate pin names (KiCad pin alternates). */
  alternates?: string[] | undefined;
}

export type SymbolGraphic = (
  | { type: 'rectangle'; x1: number; y1: number; x2: number; y2: number }
  | { type: 'line'; points: Array<[number, number]> }
  | { type: 'circle'; x: number; y: number; radius: number }
  | { type: 'arc'; x: number; y: number; radius: number; startAngle: number; endAngle: number }
  | { type: 'text'; x: number; y: number; text: string; size: number }
) & {
  /** 0/absent = common to all units, 1..n = that unit only. */
  unit?: number | undefined;
  /** 1/absent = normal body, 2 = De Morgan alternate body. */
  bodyStyle?: 1 | 2 | undefined;
};

export interface SymbolDef {
  /** Library-qualified id, e.g. `Device:R`. */
  libId: string;
  name: string;
  referencePrefix: string;
  description: string;
  keywords: string;
  footprint: string;
  datasheet?: string | undefined;
  footprintFilters?: string[] | undefined;
  pins: SymbolPin[];
  graphics: SymbolGraphic[];
}
