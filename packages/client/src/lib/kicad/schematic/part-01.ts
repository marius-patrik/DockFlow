/** Part 1 of 2 — split from ../schematic.ts; entry re-exports all parts. */
import {
  defaultPageSetup,
  GRAPHIC_HEADS,
  type PageSetup,
  parseGraphic,
  parsePageSetup,
  type SchematicGraphic,
} from '../schematic-graphics';
import {
  atom,
  childList,
  childLists,
  headOf,
  list,
  parseSexpr,
  type SExpr,
  type SList,
  scalarAt,
} from '../sexpr';
import { BUILTIN_SYMBOLS, parseSymbolDef, type SymbolDef, symbolPinsFor } from '../symbol-library';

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

export function defaultErcSettings(): ErcSettings {
  return { severities: {}, exclusions: [], pinConflicts: {}, gridMm: 1.27 };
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

export function newUuid(): string {
  return crypto.randomUUID();
}

export function emptySchematic(): Schematic {
  return {
    uuid: newUuid(),
    paper: 'A4',
    symbols: [],
    wires: [],
    labels: [],
    junctions: [],
    noConnects: [],
    busEntries: [],
    busAliases: [],
    netColors: {},
    sheets: [],
    subsheets: {},
    embeddedSymbols: [],
    ercSettings: defaultErcSettings(),
    graphics: [],
    pageSetup: defaultPageSetup(),
    preserved: [],
  };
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

export function parseSchematic(text: string): Schematic {
  const root = parseSexpr(text);
  if (headOf(root) !== 'kicad_sch') throw new Error('Not a KiCad schematic (.kicad_sch)');
  const schematic = emptySchematic();
  const uuidNode = childList(root, 'uuid');
  if (uuidNode) schematic.uuid = scalarAt(uuidNode, 1) ?? schematic.uuid;
  schematic.pageSetup = parsePageSetup(root);
  schematic.paper = schematic.pageSetup.paper;
  const libSymbols = childList(root, 'lib_symbols');
  if (libSymbols) {
    schematic.embeddedSymbols = childLists(libSymbols, 'symbol').map(parseSymbolDef);
  }
  for (const node of root.items.slice(1)) {
    const head = headOf(node);
    if (!head || !KNOWN_HEADS.has(head)) {
      schematic.preserved.push(node);
      continue;
    }
    if (node.kind !== 'list') continue;
    if (head === 'symbol') schematic.symbols.push(parsePlacedSymbol(node));
    else if (head === 'wire' || head === 'bus') schematic.wires.push(parseWire(node, head));
    else if (head === 'bus_entry') {
      const at = childList(node, 'at');
      const size = childList(node, 'size');
      schematic.busEntries.push({
        uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
        x: Number(at && scalarAt(at, 1)) || 0,
        y: Number(at && scalarAt(at, 2)) || 0,
        dx: Number(size && scalarAt(size, 1)) || 2.54,
        dy: Number(size && scalarAt(size, 2)) || 2.54,
      });
    } else if (head === 'bus_alias') {
      const members = childList(node, 'members');
      schematic.busAliases.push({
        name: scalarAt(node, 1) ?? '',
        members: members
          ? members.items.slice(1).map((item) => scalarAt(list(atom('x'), item), 1) ?? '')
          : [],
      });
    } else if (head === 'dockflow_erc_settings') {
      try {
        const parsed = JSON.parse(scalarAt(node, 1) ?? '{}') as Partial<ErcSettings>;
        schematic.ercSettings = {
          severities: parsed.severities ?? {},
          exclusions: Array.isArray(parsed.exclusions) ? parsed.exclusions : [],
          pinConflicts: parsed.pinConflicts ?? {},
          gridMm: typeof parsed.gridMm === 'number' ? parsed.gridMm : 1.27,
        };
      } catch {
        schematic.ercSettings = defaultErcSettings();
      }
    } else if (GRAPHIC_HEADS.has(head)) {
      const graphic = parseGraphic(node, newUuid());
      if (graphic) schematic.graphics.push(graphic);
    } else if (head === 'sheet') {
      schematic.sheets.push(parseSheet(node));
    } else if (
      head === 'label' ||
      head === 'global_label' ||
      head === 'hierarchical_label' ||
      head === 'netclass_flag'
    ) {
      schematic.labels.push(parseLabel(node, head));
    } else if (head === 'junction' || head === 'no_connect') {
      const at = childList(node, 'at');
      const entry = {
        uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
        x: Number(at && scalarAt(at, 1)) || 0,
        y: Number(at && scalarAt(at, 2)) || 0,
      };
      (head === 'junction' ? schematic.junctions : schematic.noConnects).push(entry);
    }
  }
  return schematic;
}

export function parseSheet(node: SList): SheetInstance {
  const at = childList(node, 'at');
  const size = childList(node, 'size');
  const properties = new Map<string, string>();
  const fields: SymbolField[] = [];
  for (const property of childLists(node, 'property')) {
    const key = scalarAt(property, 1);
    const value = scalarAt(property, 2);
    if (!key || value === null) continue;
    properties.set(key, value);
    if (key !== 'Sheetname' && key !== 'Sheetfile') {
      fields.push({ name: key, value, visible: true });
    }
  }
  const pins: SheetPin[] = childLists(node, 'pin').map((pin) => {
    const pinAt = childList(pin, 'at');
    const shape = scalarAt(pin, 2);
    return {
      uuid: scalarAt(childList(pin, 'uuid') ?? pin, 1) ?? newUuid(),
      name: scalarAt(pin, 1) ?? '',
      shape: (shape && LABEL_SHAPES.has(shape) ? shape : 'bidirectional') as LabelShape,
      x: Number(pinAt && scalarAt(pinAt, 1)) || 0,
      y: Number(pinAt && scalarAt(pinAt, 2)) || 0,
    };
  });
  const instances = childList(node, 'instances');
  const project = instances ? childList(instances, 'project') : undefined;
  const path = project ? childList(project, 'path') : undefined;
  const page = path ? scalarAt(childList(path, 'page') ?? path, 1) : null;
  return {
    uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
    name: properties.get('Sheetname') ?? 'Sheet',
    file: properties.get('Sheetfile') ?? 'sheet.kicad_sch',
    x: Number(at && scalarAt(at, 1)) || 0,
    y: Number(at && scalarAt(at, 2)) || 0,
    width: Number(size && scalarAt(size, 1)) || 50.8,
    height: Number(size && scalarAt(size, 2)) || 25.4,
    ...(page ? { page } : {}),
    ...(fields.length ? { fields } : {}),
    pins,
  };
}

export const STANDARD_FIELDS = new Set(['Reference', 'Value', 'Footprint', 'Datasheet']);

export function parsePlacedSymbol(node: SList): PlacedSymbol {
  const at = childList(node, 'at');
  const properties = new Map<string, string>();
  const fields: SymbolField[] = [];
  for (const property of childLists(node, 'property')) {
    const key = scalarAt(property, 1);
    const value = scalarAt(property, 2);
    if (!key || value === null) continue;
    properties.set(key, value);
    if (!STANDARD_FIELDS.has(key)) {
      const effects = childList(property, 'effects');
      const hide = effects ? childList(effects, 'hide') : undefined;
      fields.push({ name: key, value, visible: scalarAt(hide ?? property, 1) !== 'yes' });
    }
  }
  const mirror = scalarAt(childList(node, 'mirror') ?? node, 1);
  const flag = (head: string): boolean | undefined => {
    const child = childList(node, head);
    if (!child) return undefined;
    return scalarAt(child, 1) === 'yes';
  };
  const unit = Number(scalarAt(childList(node, 'unit') ?? node, 1));
  // KiCad 9 writes (convert N); newer files write (body_style N).
  const bodyStyle = Number(
    scalarAt(childList(node, 'body_style') ?? childList(node, 'convert') ?? node, 1),
  );
  const datasheet = properties.get('Datasheet');
  const pinSwapText = scalarAt(childList(node, 'dockflow_pin_swaps') ?? node, 1);
  const pinSwaps: Record<string, string> = {};
  if (pinSwapText) {
    for (const pair of pinSwapText.split(',')) {
      const [from, to] = pair.split('=').map((part) => part.trim());
      if (from && to && from !== to) pinSwaps[from] = to;
    }
  }
  return {
    uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
    libId: scalarAt(childList(node, 'lib_id') ?? node, 1) ?? '',
    reference: properties.get('Reference') ?? '?',
    value: properties.get('Value') ?? '',
    footprint: properties.get('Footprint') ?? '',
    x: Number(at && scalarAt(at, 1)) || 0,
    y: Number(at && scalarAt(at, 2)) || 0,
    angle: Number(at && scalarAt(at, 3)) || 0,
    ...(mirror === 'x' || mirror === 'y' ? { mirror } : {}),
    ...(datasheet && datasheet !== '~' ? { datasheet } : {}),
    ...(fields.length ? { fields } : {}),
    ...(unit > 1 ? { unit } : {}),
    ...(bodyStyle === 2 ? { bodyStyle: 2 as const } : {}),
    ...(flag('dnp') ? { dnp: true } : {}),
    ...(flag('in_bom') === false ? { inBom: false } : {}),
    ...(flag('on_board') === false ? { onBoard: false } : {}),
    ...(flag('exclude_from_sim') ? { excludeFromSim: true } : {}),
    ...(Object.keys(pinSwaps).length ? { pinSwaps } : {}),
  };
}

export function colorValue(color: SList | undefined): string | undefined {
  if (!color) return undefined;
  const [r, g, b, a] = [1, 2, 3, 4].map((index) => Number(scalarAt(color, index)) || 0);
  if (!a) return undefined;
  const hex = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, '0');
  return `#${hex(r as number)}${hex(g as number)}${hex(b as number)}`;
}

export function strokeColor(node: SList): string | undefined {
  const stroke = childList(node, 'stroke');
  return colorValue(stroke ? childList(stroke, 'color') : undefined);
}

export function parseWire(node: SList, head: 'wire' | 'bus'): Wire {
  const pts = childList(node, 'pts');
  const stroke = childList(node, 'stroke');
  const width = Number(scalarAt(childList(stroke ?? node, 'width') ?? node, 1));
  const color = strokeColor(node);
  return {
    uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
    points: (pts ? childLists(pts, 'xy') : []).map(
      (xy) => [Number(scalarAt(xy, 1)) || 0, Number(scalarAt(xy, 2)) || 0] as [number, number],
    ),
    ...(head === 'bus' ? { kind: 'bus' as const } : {}),
    ...(color ? { color } : {}),
    ...(width > 0 ? { width } : {}),
  };
}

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

export function parseRuleParamValue(raw: string): number | null {
  const match = /^\s*(-?\d+(?:\.\d+)?)\s*(mm|mil|inch|in)?\s*$/i.exec(raw);
  if (!match) return null;
  const value = Number(match[1]);
  const unit = (match[2] ?? 'mm').toLowerCase();
  if (unit === 'mil') return value * 0.0254;
  if (unit === 'inch' || unit === 'in') return value * 25.4;
  return value;
}

export function parseLabel(
  node: SList,
  kind: 'label' | 'global_label' | 'hierarchical_label' | 'netclass_flag',
): SchematicLabel {
  const at = childList(node, 'at');
  const shape = scalarAt(childList(node, 'shape') ?? node, 1);
  const effects = childList(node, 'effects');
  const font = effects ? childList(effects, 'font') : undefined;
  const size = font ? childList(font, 'size') : undefined;
  const justifyNode = effects ? childList(effects, 'justify') : undefined;
  const justify = justifyNode
    ? justifyNode.items
        .slice(1)
        .map((item) => scalarAt(list(atom('x'), item), 1))
        .find((value) => value === 'left' || value === 'right')
    : undefined;
  const fontSize = Number(size && scalarAt(size, 1));
  const angle = Number(at && scalarAt(at, 3));
  const color = colorValue(font ? childList(font, 'color') : undefined);
  const ruleParams: NetClassRuleParams = {};
  let netClass: string | undefined;
  if (kind === 'netclass_flag') {
    netClass = scalarAt(node, 1) ?? '';
    for (const property of childLists(node, 'property')) {
      const key = (scalarAt(property, 1) ?? '').toLowerCase().replace(/[\s-]/g, '_');
      const value = scalarAt(property, 2) ?? '';
      if (key === 'netclass' || key === 'net_class') netClass = value;
      const param = RULE_PARAM_PROPERTIES[key];
      if (param) {
        const parsed = parseRuleParamValue(value);
        if (parsed !== null) ruleParams[param] = param === 'priority' ? Math.round(parsed) : parsed;
      }
    }
  }
  return {
    uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
    text: scalarAt(node, 1) ?? '',
    x: Number(at && scalarAt(at, 1)) || 0,
    y: Number(at && scalarAt(at, 2)) || 0,
    kind,
    ...(shape && LABEL_SHAPES.has(shape) ? { shape: shape as LabelShape } : {}),
    ...(angle ? { angle } : {}),
    ...(justify ? { justify: justify as 'left' | 'right' } : {}),
    ...(fontSize > 0 && fontSize !== 1.27 ? { fontSize } : {}),
    ...(font && childList(font, 'bold') ? { bold: true } : {}),
    ...(font && childList(font, 'italic') ? { italic: true } : {}),
    ...(color ? { color } : {}),
    ...(kind === 'netclass_flag' ? { netClass: netClass ?? scalarAt(node, 1) ?? '' } : {}),
    ...(Object.keys(ruleParams).length ? { ruleParams } : {}),
  };
}

/**
 * Bus member expansion: vector `DATA[0..7]` → DATA0..DATA7 (either
 * direction), group `{SDA SCL}` → members, alias name → its members.
 * Plain names expand to themselves. Returns null for junk bus syntax.
 */
export function expandBusMembers(text: string, aliases: BusAlias[] = []): string[] | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const alias = aliases.find((entry) => entry.name === trimmed);
  if (alias) return [...alias.members];
  const vector = /^([^\s[\]{}]+)\[(\d+)\.\.(\d+)\]$/.exec(trimmed);
  if (vector) {
    const [, prefix, fromText, toText] = vector as unknown as [string, string, string, string];
    const from = Number(fromText);
    const to = Number(toText);
    if (Math.abs(to - from) > 1023) return null;
    const step = to >= from ? 1 : -1;
    const members: string[] = [];
    for (let index = from; ; index += step) {
      members.push(`${prefix}${index}`);
      if (index === to) break;
    }
    return members;
  }
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    const members = trimmed
      .slice(1, -1)
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .flatMap((member) => expandBusMembers(member, aliases) ?? []);
    return members.length ? members : null;
  }
  if (/[[\]{}]/.test(trimmed)) return null;
  return [trimmed];
}

/** True when label text names a bus (vector, group or alias). */
export function isBusName(text: string, aliases: BusAlias[] = []): boolean {
  const members = expandBusMembers(text, aliases);
  return Boolean(members && (members.length > 1 || /[[{}]/.test(text.trim())));
}

export function symbolDefFor(schematic: Schematic, libId: string): SymbolDef | undefined {
  return (
    schematic.embeddedSymbols.find((def) => def.libId === libId) ??
    BUILTIN_SYMBOLS.find((def) => def.libId === libId)
  );
}

/** Pin connection points of a placed symbol in sheet coordinates. */
export function placedPins(
  schematic: Schematic,
  placed: PlacedSymbol,
): Array<{ number: string; name: string; x: number; y: number; electricalType: string }> {
  const def = symbolDefFor(schematic, placed.libId);
  if (!def) return [];
  const radians = (placed.angle * Math.PI) / 180;
  return symbolPinsFor(def, placed.unit ?? 1, placed.bodyStyle ?? 1).map((pin) => {
    // Symbol space is Y-up; sheet space is Y-down.
    let x = pin.x;
    let y = -pin.y;
    if (placed.mirror === 'x') y = -y;
    if (placed.mirror === 'y') x = -x;
    const rotatedX = x * Math.cos(radians) - y * Math.sin(radians);
    const rotatedY = x * Math.sin(radians) + y * Math.cos(radians);
    return {
      number: placed.pinSwaps?.[pin.number] ?? pin.number,
      name: pin.name,
      x: placed.x + rotatedX,
      y: placed.y + rotatedY,
      electricalType: pin.electricalType,
    };
  });
}

export interface Net {
  name: string;
  pins: Array<{ reference: string; pin: string }>;
  labels: string[];
  /** Net-class directive flags touching this net (slice 38). */
  directiveUuids?: string[] | undefined;
}
