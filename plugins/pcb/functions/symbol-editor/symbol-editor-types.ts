import type { PinElectricalType, SymbolPin } from '../symbol-library';

export const PIN_ELECTRICAL_TYPES: PinElectricalType[] = [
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
];

export const PIN_GRAPHIC_STYLES = [
  'line',
  'inverted',
  'clock',
  'inverted_clock',
  'input_low',
  'clock_low',
  'output_low',
  'edge_clock_high',
  'non_logic',
] as const;

export type PinGraphicStyle = (typeof PIN_GRAPHIC_STYLES)[number];

export interface PinAlternate {
  name: string;
  electricalType: PinElectricalType;
  graphicStyle: PinGraphicStyle;
}

export interface EditorPin
  extends Omit<SymbolPin, 'alternates' | 'graphicStyle' | 'unit' | 'bodyStyle'> {
  graphicStyle: PinGraphicStyle;
  /** 0 = common to all units, 1..n = that unit only. */
  unit: number;
  /** 1 = normal body, 2 = De Morgan alternate body. */
  bodyStyle: 1 | 2;
  nameSize: number;
  numberSize: number;
  nameVisible: boolean;
  numberVisible: boolean;
  alternates: PinAlternate[];
}

export type GraphicFill = 'none' | 'foreground' | 'background';

export type GraphicStrokeStyle = 'default' | 'solid' | 'dash' | 'dot' | 'dash_dot';

export interface EditorGraphic {
  type: 'rectangle' | 'line' | 'circle' | 'arc' | 'polygon' | 'bezier' | 'text';
  points: Array<[number, number]>;
  radius?: number | undefined;
  startAngle?: number | undefined;
  endAngle?: number | undefined;
  text?: string | undefined;
  size?: number | undefined;
  fill: GraphicFill;
  strokeWidth: number;
  strokeStyle: GraphicStrokeStyle;
  unit: number;
  bodyStyle: 1 | 2;
}

export interface SymbolField {
  name: string;
  value: string;
  visible: boolean;
  x: number;
  y: number;
  size: number;
  bold: boolean;
  italic: boolean;
}

export interface EditableSymbol {
  libId: string;
  name: string;
  referencePrefix: string;
  description: string;
  keywords: string;
  datasheet: string;
  footprint: string;
  footprintFilters: string[];
  /** Parent libId for a derived symbol; pins/graphics inherit on resolve. */
  extends?: string | undefined;
  unitCount: number;
  fields: SymbolField[];
  pins: EditorPin[];
  graphics: EditorGraphic[];
}

export const GRID = 1.27;

export interface CreateSymbolOptions {
  name: string;
  library?: string | undefined;
  referencePrefix?: string | undefined;
  pinCount?: number | undefined;
  unitCount?: number | undefined;
  description?: string | undefined;
}

export type WizardKind = 'dip' | 'qfp' | 'bga';

export interface WizardOptions {
  kind: WizardKind;
  name: string;
  library?: string | undefined;
  /** DIP/QFP total pins; BGA uses rows × cols. */
  pinCount?: number | undefined;
  rows?: number | undefined;
  cols?: number | undefined;
  referencePrefix?: string | undefined;
}

export interface LibraryTreeEntry {
  library: string;
  symbols: Array<{ libId: string; name: string; derived: boolean; pinCount: number }>;
}
