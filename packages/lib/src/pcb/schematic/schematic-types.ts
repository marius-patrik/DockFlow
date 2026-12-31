import {
  GRAPHIC_HEADS,
  type PageSetup,
  type SchematicGraphic,
} from '@dockflow/lib/pcb/schematic-graphics';
import type { SExpr } from '@dockflow/lib/pcb/sexpr';
import type { SymbolDef } from '@dockflow/lib/pcb/symbol-library';

export interface SymbolField {
  name: string;
  value: string;
  /** Shown on the sheet; KiCad hides most custom fields by default. */
  visible: boolean;
}

export interface PlacedSymbol {
  uuid: string;
  libId: string;
  reference: string;
  value: string;
  footprint: string;
  x: number;
  y: number;
  angle: number;
  /** Datasheet property; absent means KiCad's `~` placeholder. */
  datasheet?: string | undefined;
  /** Custom fields beyond Reference/Value/Footprint/Datasheet, in file order. */
  fields?: SymbolField[] | undefined;
  /** Multi-unit package unit (1-based); absent means unit 1. */
  unit?: number | undefined;
  /** Do-not-populate; absent means populate. */
  dnp?: boolean | undefined;
  /** Included in BOM; absent means yes. */
  inBom?: boolean | undefined;
  /** Forward-annotated to the board; absent means yes. */
  onBoard?: boolean | undefined;
  /** Excluded from simulation; absent means no. */
  excludeFromSim?: boolean | undefined;
  mirror?: 'x' | 'y' | undefined;
  /** Per-instance reference annotation keyed by sheet instance path. */
  instanceRefs?: Record<string, string> | undefined;
  /** 1/absent = normal body, 2 = De Morgan alternate body. */
  bodyStyle?: 1 | 2 | undefined;
  /** Pin-number remap from pin swapping (slice 38): physical -> effective. */
  pinSwaps?: Record<string, string> | undefined;
}

export interface Wire {
  uuid: string;
  points: Array<[number, number]>;
  /** Bus geometry carries named members; absent means an ordinary wire. */
  kind?: 'wire' | 'bus' | undefined;
  /** Stroke colour as #rrggbb; absent means theme default. */
  color?: string | undefined;
  /** Stroke width in mm; absent means KiCad default. */
  width?: number | undefined;
}

export type LabelShape = 'input' | 'output' | 'bidirectional' | 'tri_state' | 'passive';

export interface NetClassRuleParams {
  clearance?: number | undefined;
  trackWidth?: number | undefined;
  viaDiameter?: number | undefined;
  viaDrill?: number | undefined;
  diffPairWidth?: number | undefined;
  diffPairGap?: number | undefined;
  priority?: number | undefined;
}

export interface SchematicLabel {
  uuid: string;
  text: string;
  x: number;
  y: number;
  kind: 'label' | 'global_label' | 'hierarchical_label' | 'netclass_flag';
  /** Net class assigned by a netclass_flag directive (slice 38). */
  netClass?: string | undefined;
  /** Custom rule parameters carried by the directive (slice 38). */
  ruleParams?: NetClassRuleParams | undefined;
  /** Direction shape for global/hierarchical labels. */
  shape?: LabelShape | undefined;
  angle?: number | undefined;
  justify?: 'left' | 'right' | 'center' | undefined;
  fontSize?: number | undefined;
  bold?: boolean | undefined;
  italic?: boolean | undefined;
  color?: string | undefined;
}

/** Diagonal stub joining a wire to a bus (KiCad `bus_entry`). */
export interface BusEntry {
  uuid: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
}

/** Named bus member list (KiCad `bus_alias`). */
export interface BusAlias {
  name: string;
  members: string[];
}

export interface SheetPin {
  uuid: string;
  name: string;
  shape: LabelShape;
  /** Absolute position on the parent sheet. */
  x: number;
  y: number;
}

/** Hierarchical sheet box placed on a parent sheet (KiCad `sheet`). */
export interface SheetInstance {
  uuid: string;
  name: string;
  file: string;
  x: number;
  y: number;
  width: number;
  height: number;
  page?: string | undefined;
  fields?: SymbolField[] | undefined;
  pins: SheetPin[];
}

export interface ErcExclusion {
  rule: string;
  reference?: string | undefined;
  message?: string | undefined;
  sheetPath?: string | undefined;
  comment: string;
}

/** Project ERC configuration (slice 30), carried on the root sheet. */
export interface ErcSettings {
  severities: Record<string, 'error' | 'warning' | 'ignore'>;
  exclusions: ErcExclusion[];
  /** Pin-conflict overrides keyed `typeA|typeB` (sorted pair). */
  pinConflicts: Record<string, 'error' | 'warning' | 'ok'>;
  gridMm: number;
}

export interface Schematic {
  uuid: string;
  paper: string;
  symbols: PlacedSymbol[];
  wires: Wire[];
  labels: SchematicLabel[];
  junctions: Array<{ uuid: string; x: number; y: number }>;
  noConnects: Array<{ uuid: string; x: number; y: number }>;
  busEntries: BusEntry[];
  busAliases: BusAlias[];
  /** Per-net highlight colour assignment, keyed by net name. */
  netColors: Record<string, string>;
  /** Hierarchical sheet boxes placed on this sheet. */
  sheets: SheetInstance[];
  /** Embedded subsheet documents keyed by sheet file name. */
  subsheets: Record<string, Schematic>;
  /** Embedded symbol definitions from lib_symbols (self-contained file). */
  embeddedSymbols: SymbolDef[];
  /** ERC configuration; meaningful on the root sheet (slice 30). */
  ercSettings: ErcSettings;
  /** Graphic/text/image/table items (slice 32). */
  graphics: SchematicGraphic[];
  /** Page setup + title block (slice 32); `paper` mirrors pageSetup.paper. */
  pageSetup: PageSetup;
  /** Unknown top-level nodes, re-emitted verbatim on save. */
  preserved: SExpr[];
}

export const KNOWN_HEADS = new Set([
  'version',
  'generator',
  'generator_version',
  'uuid',
  'paper',
  'lib_symbols',
  'symbol',
  'wire',
  'bus',
  'label',
  'global_label',
  'hierarchical_label',
  'netclass_flag',
  'junction',
  'no_connect',
  'bus_entry',
  'bus_alias',
  'sheet',
  'sheet_instances',
  'embedded_fonts',
  'dockflow_erc_settings',
  'title_block',
  'dockflow_page_margins',
  ...GRAPHIC_HEADS,
]);

export const STANDARD_FIELDS = new Set(['Reference', 'Value', 'Footprint', 'Datasheet']);

export const LABEL_SHAPES = new Set(['input', 'output', 'bidirectional', 'tri_state', 'passive']);

export const RULE_PARAM_PROPERTIES: Record<string, keyof NetClassRuleParams> = {
  clearance: 'clearance',
  track_width: 'trackWidth',
  trackwidth: 'trackWidth',
  via_diameter: 'viaDiameter',
  via_drill: 'viaDrill',
  diff_pair_width: 'diffPairWidth',
  diff_pair_gap: 'diffPairGap',
  priority: 'priority',
};

export interface Net {
  name: string;
  pins: Array<{ reference: string; pin: string }>;
  labels: string[];
  /** Net-class directive flags touching this net (slice 38). */
  directiveUuids?: string[] | undefined;
}
