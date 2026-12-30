import type { SymbolField } from './schematic';
import type { SymbolDef } from './symbol-library';

export interface SymbolChooserState {
  recents: string[];
  favourites: string[];
}

export interface ChooserEntry {
  def: SymbolDef;
  score: number;
  recent: boolean;
  favourite: boolean;
  unitCount: number;
  bodyStyles: Array<1 | 2>;
  pinCount: number;
}

export interface PlaceSymbolOptions {
  x: number;
  y: number;
  unit?: number | undefined;
  bodyStyle?: 1 | 2 | undefined;
  /** Existing package reference to place another unit of. */
  reference?: string | undefined;
  value?: string | undefined;
  angle?: number | undefined;
}

export interface PinTableRow {
  number: string;
  name: string;
  electricalType: string;
  graphicStyle: string;
  hidden: boolean;
  alternates: string[];
  x: number;
  y: number;
  net: string | null;
  noConnect: boolean;
}

export type FieldMergeMode = 'keep' | 'library' | 'reset';

export interface SymbolLinkStatus {
  uuid: string;
  reference: string;
  libId: string;
  status: 'current' | 'changed' | 'missing' | 'embedded-only';
}

export interface SymbolProperties {
  uuid: string;
  libId: string;
  reference: string;
  value: string;
  footprint: string;
  datasheet: string;
  x: number;
  y: number;
  angle: number;
  mirror: 'x' | 'y' | null;
  unit: number;
  unitCount: number;
  bodyStyle: 1 | 2;
  bodyStyles: Array<1 | 2>;
  dnp: boolean;
  inBom: boolean;
  onBoard: boolean;
  excludeFromSim: boolean;
  fields: SymbolField[];
}
