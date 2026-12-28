/**
 * Schematic document model (slice 1): symbols, wires, labels, junctions.
 * Parses `.kicad_sch`, preserves unknown top-level nodes verbatim, and
 * compiles connectivity (nets) + basic ERC from the graph. Coordinates
 * are KiCad millimetres, Y down on the sheet.
 */

import {
  defaultPageSetup,
  GRAPHIC_HEADS,
  graphicToSexpr,
  type PageSetup,
  pageSetupToSexpr,
  parseGraphic,
  parsePageSetup,
  type SchematicGraphic,
} from './schematic-graphics';
import {
  atom,
  childList,
  childLists,
  formatNumber,
  headOf,
  list,
  parseSexpr,
  type SExpr,
  type SList,
  scalarAt,
  serializeSexpr,
  str,
} from './sexpr';
import {
  BUILTIN_SYMBOLS,
  parseSymbolDef,
  type SymbolDef,
  symbolDefToSexpr,
  symbolPinsFor,
} from './symbol-library';

export type { PageSetup, SchematicGraphic } from './schematic-graphics';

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

const KNOWN_HEADS = new Set([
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

function parseSheet(node: SList): SheetInstance {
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

const STANDARD_FIELDS = new Set(['Reference', 'Value', 'Footprint', 'Datasheet']);

function parsePlacedSymbol(node: SList): PlacedSymbol {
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

function colorValue(color: SList | undefined): string | undefined {
  if (!color) return undefined;
  const [r, g, b, a] = [1, 2, 3, 4].map((index) => Number(scalarAt(color, index)) || 0);
  if (!a) return undefined;
  const hex = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, '0');
  return `#${hex(r as number)}${hex(g as number)}${hex(b as number)}`;
}

function strokeColor(node: SList): string | undefined {
  const stroke = childList(node, 'stroke');
  return colorValue(stroke ? childList(stroke, 'color') : undefined);
}

function parseWire(node: SList, head: 'wire' | 'bus'): Wire {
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

const LABEL_SHAPES = new Set(['input', 'output', 'bidirectional', 'tri_state', 'passive']);

const RULE_PARAM_PROPERTIES: Record<string, keyof NetClassRuleParams> = {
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

function parseLabel(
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

/** Connectivity compiler: pins + wire endpoints + junctions + labels → nets. */
export function compileNets(schematic: Schematic): Net[] {
  const key = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    let rootId = id;
    while (parent.get(rootId) && parent.get(rootId) !== rootId)
      rootId = parent.get(rootId) as string;
    parent.set(id, rootId);
    return rootId;
  };
  const union = (a: string, b: string) => {
    if (!parent.has(a)) parent.set(a, a);
    if (!parent.has(b)) parent.set(b, b);
    parent.set(find(a), find(b));
  };
  // Ordinary wires join their points; points lying on a wire segment
  // join too. Bus geometry carries named members and never joins pins.
  const ordinaryWires = schematic.wires.filter((wire) => wire.kind !== 'bus');
  const wirePoints: Array<[number, number]> = [];
  for (const wire of ordinaryWires) {
    for (let i = 0; i < wire.points.length; i++) {
      const point = wire.points[i] as [number, number];
      wirePoints.push(point);
      if (i > 0) {
        const prev = wire.points[i - 1] as [number, number];
        union(key(prev[0], prev[1]), key(point[0], point[1]));
      }
    }
  }
  const onSegment = (
    px: number,
    py: number,
    [ax, ay]: [number, number],
    [bx, by]: [number, number],
  ) => {
    const cross = (px - ax) * (by - ay) - (py - ay) * (bx - ax);
    if (Math.abs(cross) > 0.001) return false;
    return (
      px >= Math.min(ax, bx) - 0.001 &&
      px <= Math.max(ax, bx) + 0.001 &&
      py >= Math.min(ay, by) - 0.001 &&
      py <= Math.max(ay, by) + 0.001
    );
  };
  const joinPoint = (x: number, y: number) => {
    const id = key(x, y);
    if (!parent.has(id)) parent.set(id, id);
    for (const wire of ordinaryWires) {
      for (let i = 1; i < wire.points.length; i++) {
        if (
          onSegment(
            x,
            y,
            wire.points[i - 1] as [number, number],
            wire.points[i] as [number, number],
          )
        ) {
          union(id, key(...(wire.points[i] as [number, number])));
        }
      }
    }
    return find(id);
  };
  for (const junction of schematic.junctions) joinPoint(junction.x, junction.y);
  const pinNets = new Map<string, Net>();
  const netFor = (rootId: string): Net => {
    let net = pinNets.get(rootId);
    if (!net) {
      net = { name: '', pins: [], labels: [] };
      pinNets.set(rootId, net);
    }
    return net;
  };
  for (const placed of schematic.symbols) {
    for (const pin of placedPins(schematic, placed)) {
      netFor(joinPoint(pin.x, pin.y)).pins.push({ reference: placed.reference, pin: pin.number });
    }
  }
  // Labels: same-name labels join (local within the sheet, global
  // everywhere, hierarchical by name until sheet pins land). Bus-syntax
  // labels name bus members instead of joining wire geometry.
  const labelPriority = {
    global_label: 0,
    hierarchical_label: 1,
    label: 2,
    netclass_flag: 3,
  } as const;
  const namedRoots = new Map<string, { root: string; priority: number }>();
  const busLabelMembers = new Map<string, string[]>();
  for (const label of schematic.labels) {
    if (label.kind === 'netclass_flag') {
      const net = netFor(joinPoint(label.x, label.y));
      net.directiveUuids = [...(net.directiveUuids ?? []), label.uuid];
      continue;
    }
    if (isBusName(label.text, schematic.busAliases)) {
      busLabelMembers.set(label.text, expandBusMembers(label.text, schematic.busAliases) ?? []);
      continue;
    }
    const root = joinPoint(label.x, label.y);
    const existing = namedRoots.get(label.text);
    if (existing) union(root, existing.root);
    if (!existing || labelPriority[label.kind] < existing.priority) {
      namedRoots.set(label.text, { root: find(root), priority: labelPriority[label.kind] });
    }
    netFor(find(root)).labels.push(label.text);
  }
  // Bus entries: a wire reaching a bus through a diagonal stub joins
  // the member net named by its label; members are shared across every
  // bus segment carrying the same bus label.
  const busWires = schematic.wires.filter((wire) => wire.kind === 'bus');
  const onBus = (x: number, y: number) =>
    busWires.some((wire) =>
      wire.points.some(
        (point, index) =>
          index > 0 && onSegment(x, y, wire.points[index - 1] as [number, number], point),
      ),
    );
  const memberRoots = new Map<string, string>();
  for (const members of busLabelMembers.values()) {
    for (const member of members) {
      if (!memberRoots.has(member)) memberRoots.set(member, `bus:${member}`);
      const named = namedRoots.get(member);
      if (named) union(memberRoots.get(member) as string, named.root);
    }
  }
  for (const entry of schematic.busEntries) {
    const ends: Array<[number, number]> = [
      [entry.x, entry.y],
      [entry.x + entry.dx, entry.y + entry.dy],
    ];
    if (!ends.some(([x, y]) => onBus(x, y))) continue;
    for (const [x, y] of ends) {
      const root = joinPoint(x, y);
      const labelsHere = schematic.labels.filter(
        (label) =>
          !isBusName(label.text, schematic.busAliases) &&
          find(joinPoint(label.x, label.y)) === find(root),
      );
      for (const label of labelsHere) {
        const memberRoot = memberRoots.get(label.text);
        if (memberRoot) union(root, memberRoot);
      }
    }
  }
  // Member nets with no wire label still exist as named nets.
  for (const [member, root] of memberRoots) {
    const net = netFor(find(root));
    if (!net.labels.includes(member)) net.labels.push(member);
  }
  // Sheet pins are connection points named by the pin (hierarchical).
  for (const sheet of schematic.sheets) {
    for (const pin of sheet.pins) {
      const root = joinPoint(pin.x, pin.y);
      const existing = namedRoots.get(pin.name);
      if (existing) union(root, existing.root);
      if (!existing || 1 < existing.priority) {
        namedRoots.set(pin.name, { root: find(root), priority: 1 });
      }
      const net = netFor(find(root));
      if (!net.labels.includes(pin.name)) net.labels.push(pin.name);
    }
  }
  // Power symbols name their net (lowest naming precedence).
  for (const placed of schematic.symbols) {
    if (!placed.libId.startsWith('power:') || placed.libId === 'power:PWR_FLAG') continue;
    for (const pin of placedPins(schematic, placed)) {
      netFor(joinPoint(pin.x, pin.y)).labels.push(placed.value || placed.libId.slice(6));
    }
  }
  // Roots may have merged after nets were created; fold by final root.
  const folded = new Map<string, Net>();
  for (const [root, net] of pinNets) {
    const finalRoot = find(root);
    const target = folded.get(finalRoot) ?? { name: '', pins: [], labels: [] };
    target.pins.push(...net.pins);
    for (const label of net.labels) if (!target.labels.includes(label)) target.labels.push(label);
    for (const uuid of net.directiveUuids ?? [])
      target.directiveUuids = [...new Set([...(target.directiveUuids ?? []), uuid])];
    folded.set(finalRoot, target);
  }
  const priorityOf = (name: string) => namedRoots.get(name)?.priority ?? 3;
  let unnamed = 0;
  return [...folded.values()]
    .filter((net) => net.pins.length > 0 || net.labels.length > 0)
    .map((net) => ({
      ...net,
      labels: [...net.labels].sort((a, b) => priorityOf(a) - priorityOf(b)),
      name:
        [...net.labels].sort((a, b) => priorityOf(a) - priorityOf(b))[0] ?? `Net-(${++unnamed})`,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export interface ErcMarker {
  severity: 'error' | 'warning';
  rule: string;
  message: string;
  reference?: string | undefined;
  /** Click-to-locate target (slice 30). */
  x?: number | undefined;
  y?: number | undefined;
  uuid?: string | undefined;
  sheetPath?: string | undefined;
  sheetName?: string | undefined;
}

/**
 * References used by more than one package. Units of one multi-unit
 * package share a reference legitimately (U1A/U1B); the same unit twice,
 * or one reference across different library symbols, is a duplicate.
 */
export function duplicateReferences(schematic: Schematic): string[] {
  const byReference = new Map<string, { libIds: Set<string>; units: Map<number, number> }>();
  for (const placed of schematic.symbols) {
    if (placed.reference.startsWith('#')) continue;
    let entry = byReference.get(placed.reference);
    if (!entry) {
      entry = { libIds: new Set(), units: new Map() };
      byReference.set(placed.reference, entry);
    }
    entry.libIds.add(placed.libId);
    const unit = placed.unit ?? 1;
    entry.units.set(unit, (entry.units.get(unit) ?? 0) + 1);
  }
  return [...byReference.entries()]
    .filter(([, entry]) => entry.libIds.size > 1 || [...entry.units.values()].some((n) => n > 1))
    .map(([reference]) => reference);
}

/** Basic ERC: duplicate references, unconnected pins, single-pin nets. */
export function runErc(schematic: Schematic): ErcMarker[] {
  const markers: ErcMarker[] = [];
  for (const reference of duplicateReferences(schematic)) {
    markers.push({
      severity: 'error',
      rule: 'duplicate_reference',
      reference,
      message: `Reference ${reference} is used more than once`,
    });
  }
  const noConnectKeys = new Set(
    schematic.noConnects.map((nc) => `${Math.round(nc.x * 1000)},${Math.round(nc.y * 1000)}`),
  );
  for (const net of compileNets(schematic)) {
    if (net.pins.length === 1 && net.labels.length === 0) {
      const only = net.pins[0] as { reference: string; pin: string };
      markers.push({
        severity: 'warning',
        rule: 'unconnected_pin',
        reference: only.reference,
        message: `Pin ${only.pin} of ${only.reference} is not connected`,
      });
    }
  }
  for (const placed of schematic.symbols) {
    for (const pin of placedPins(schematic, placed)) {
      if (noConnectKeys.has(`${Math.round(pin.x * 1000)},${Math.round(pin.y * 1000)}`)) continue;
      if (pin.electricalType === 'power_in' && !placed.libId.startsWith('power:')) {
        const net = compileNets(schematic).find((candidate) =>
          candidate.pins.some((p) => p.reference === placed.reference && p.pin === pin.number),
        );
        const drivenByFlag =
          net &&
          schematic.symbols.some(
            (candidate) =>
              candidate.libId === 'power:PWR_FLAG' &&
              net.pins.some((p) => p.reference === candidate.reference),
          );
        if (net && net.labels.length === 0 && !drivenByFlag) {
          markers.push({
            severity: 'error',
            rule: 'power_pin_not_driven',
            reference: placed.reference,
            message: `Power pin ${pin.name} of ${placed.reference} is not driven by a power net`,
          });
        }
      }
    }
  }
  return markers;
}

function colorNode(hex: string): SList {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return list(
    atom('color'),
    atom((value >> 16) & 255),
    atom((value >> 8) & 255),
    atom(value & 255),
    atom(1),
  );
}

export function serializeSchematic(schematic: Schematic): string {
  const usedLibIds = new Set(schematic.symbols.map((symbol) => symbol.libId));
  const embedded = [...usedLibIds]
    .map((libId) => symbolDefFor(schematic, libId))
    .filter((def): def is SymbolDef => Boolean(def));
  const property = (key: string, value: string, x: number, y: number, visible = true) =>
    list(
      atom('property'),
      str(key),
      str(value),
      list(atom('at'), atom(formatNumber(x)), atom(formatNumber(y)), atom(0)),
      list(
        atom('effects'),
        list(atom('font'), list(atom('size'), atom('1.27'), atom('1.27'))),
        ...(visible ? [] : [list(atom('hide'), atom('yes'))]),
      ),
    );
  const root = list(
    atom('kicad_sch'),
    list(atom('version'), atom(20231120)),
    list(atom('generator'), str('dockflow')),
    list(atom('generator_version'), str('9.0')),
    list(atom('uuid'), str(schematic.uuid)),
    ...pageSetupToSexpr({ ...schematic.pageSetup, paper: schematic.paper }),
    ...(JSON.stringify(schematic.ercSettings) !== JSON.stringify(defaultErcSettings())
      ? [list(atom('dockflow_erc_settings'), str(JSON.stringify(schematic.ercSettings)))]
      : []),
    list(atom('lib_symbols'), ...embedded.map(symbolDefToSexpr)),
    ...schematic.symbols.map((placed) =>
      list(
        atom('symbol'),
        list(atom('lib_id'), str(placed.libId)),
        list(
          atom('at'),
          atom(formatNumber(placed.x)),
          atom(formatNumber(placed.y)),
          atom(placed.angle),
        ),
        ...(placed.mirror ? [list(atom('mirror'), atom(placed.mirror))] : []),
        list(atom('unit'), atom(placed.unit ?? 1)),
        list(atom('convert'), atom(placed.bodyStyle ?? 1)),
        list(atom('exclude_from_sim'), atom(placed.excludeFromSim ? 'yes' : 'no')),
        list(atom('in_bom'), atom(placed.inBom === false ? 'no' : 'yes')),
        list(atom('on_board'), atom(placed.onBoard === false ? 'no' : 'yes')),
        list(atom('dnp'), atom(placed.dnp ? 'yes' : 'no')),
        list(atom('uuid'), str(placed.uuid)),
        ...(placed.pinSwaps && Object.keys(placed.pinSwaps).length
          ? [
              list(
                atom('dockflow_pin_swaps'),
                str(
                  Object.entries(placed.pinSwaps)
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([from, to]) => `${from}=${to}`)
                    .join(','),
                ),
              ),
            ]
          : []),
        property('Reference', placed.reference, placed.x + 2.54, placed.y - 2.54),
        property('Value', placed.value, placed.x + 2.54, placed.y + 2.54),
        property('Footprint', placed.footprint, placed.x, placed.y, false),
        property('Datasheet', placed.datasheet ?? '~', placed.x, placed.y, false),
        ...(placed.fields ?? []).map((field) =>
          property(field.name, field.value, placed.x, placed.y, field.visible),
        ),
        list(
          atom('instances'),
          list(
            atom('project'),
            str('dockflow'),
            list(
              atom('path'),
              str(`/${schematic.uuid}`),
              list(atom('reference'), str(placed.reference)),
              list(atom('unit'), atom(placed.unit ?? 1)),
              list(atom('convert'), atom(placed.bodyStyle ?? 1)),
            ),
          ),
        ),
      ),
    ),
    ...schematic.busAliases.map((alias) =>
      list(atom('bus_alias'), str(alias.name), list(atom('members'), ...alias.members.map(str))),
    ),
    ...schematic.wires.map((wire) =>
      list(
        atom(wire.kind === 'bus' ? 'bus' : 'wire'),
        list(
          atom('pts'),
          ...wire.points.map(([x, y]) =>
            list(atom('xy'), atom(formatNumber(x)), atom(formatNumber(y))),
          ),
        ),
        list(
          atom('stroke'),
          list(atom('width'), atom(formatNumber(wire.width ?? 0))),
          list(atom('type'), atom('default')),
          ...(wire.color ? [colorNode(wire.color)] : []),
        ),
        list(atom('uuid'), str(wire.uuid)),
      ),
    ),
    ...schematic.busEntries.map((entry) =>
      list(
        atom('bus_entry'),
        list(atom('at'), atom(formatNumber(entry.x)), atom(formatNumber(entry.y))),
        list(atom('size'), atom(formatNumber(entry.dx)), atom(formatNumber(entry.dy))),
        list(atom('stroke'), list(atom('width'), atom(0)), list(atom('type'), atom('default'))),
        list(atom('uuid'), str(entry.uuid)),
      ),
    ),
    ...schematic.junctions.map((junction) =>
      list(
        atom('junction'),
        list(atom('at'), atom(formatNumber(junction.x)), atom(formatNumber(junction.y))),
        list(atom('diameter'), atom(0)),
        list(atom('color'), atom(0), atom(0), atom(0), atom(0)),
        list(atom('uuid'), str(junction.uuid)),
      ),
    ),
    ...schematic.noConnects.map((nc) =>
      list(
        atom('no_connect'),
        list(atom('at'), atom(formatNumber(nc.x)), atom(formatNumber(nc.y))),
        list(atom('uuid'), str(nc.uuid)),
      ),
    ),
    ...schematic.labels.map((label) =>
      list(
        atom(label.kind),
        str(label.kind === 'netclass_flag' ? (label.netClass ?? label.text) : label.text),
        ...(label.kind === 'netclass_flag'
          ? [list(atom('length'), atom('2.54')), list(atom('shape'), atom('round'))]
          : []),
        ...(label.shape ? [list(atom('shape'), atom(label.shape))] : []),
        list(
          atom('at'),
          atom(formatNumber(label.x)),
          atom(formatNumber(label.y)),
          atom(label.angle ?? 0),
        ),
        list(
          atom('effects'),
          list(
            atom('font'),
            list(
              atom('size'),
              atom(formatNumber(label.fontSize ?? 1.27)),
              atom(formatNumber(label.fontSize ?? 1.27)),
            ),
            ...(label.bold ? [list(atom('bold'), atom('yes'))] : []),
            ...(label.italic ? [list(atom('italic'), atom('yes'))] : []),
            ...(label.color ? [colorNode(label.color)] : []),
          ),
          list(atom('justify'), atom(label.justify ?? 'left'), atom('bottom')),
        ),
        list(atom('uuid'), str(label.uuid)),
        ...(label.kind === 'netclass_flag'
          ? [
              property('Netclass', label.netClass ?? label.text, label.x, label.y),
              ...(
                [
                  ['Clearance', label.ruleParams?.clearance],
                  ['Track_width', label.ruleParams?.trackWidth],
                  ['Via_diameter', label.ruleParams?.viaDiameter],
                  ['Via_drill', label.ruleParams?.viaDrill],
                  ['Diff_pair_width', label.ruleParams?.diffPairWidth],
                  ['Diff_pair_gap', label.ruleParams?.diffPairGap],
                ] as Array<[string, number | undefined]>
              )
                .filter((entry): entry is [string, number] => entry[1] !== undefined)
                .map(([key, value]) => property(key, `${formatNumber(value)}mm`, label.x, label.y)),
              ...(label.ruleParams?.priority !== undefined
                ? [property('Priority', String(label.ruleParams.priority), label.x, label.y)]
                : []),
            ]
          : []),
      ),
    ),
    ...schematic.sheets.map((sheet) =>
      list(
        atom('sheet'),
        list(atom('at'), atom(formatNumber(sheet.x)), atom(formatNumber(sheet.y))),
        list(atom('size'), atom(formatNumber(sheet.width)), atom(formatNumber(sheet.height))),
        list(atom('exclude_from_sim'), atom('no')),
        list(atom('in_bom'), atom('yes')),
        list(atom('on_board'), atom('yes')),
        list(atom('dnp'), atom('no')),
        list(atom('fields_autoplaced'), atom('yes')),
        list(
          atom('stroke'),
          list(atom('width'), atom('0.1524')),
          list(atom('type'), atom('solid')),
          list(atom('color'), atom(0), atom(0), atom(0), atom(0)),
        ),
        list(atom('fill'), list(atom('color'), atom(0), atom(0), atom(0), atom(0))),
        list(atom('uuid'), str(sheet.uuid)),
        property('Sheetname', sheet.name, sheet.x, sheet.y - 1.27),
        property('Sheetfile', sheet.file, sheet.x, sheet.y + sheet.height + 1.27),
        ...(sheet.fields ?? []).map((field) =>
          property(field.name, field.value, sheet.x, sheet.y, field.visible),
        ),
        ...sheet.pins.map((pin) =>
          list(
            atom('pin'),
            str(pin.name),
            atom(pin.shape),
            list(atom('at'), atom(formatNumber(pin.x)), atom(formatNumber(pin.y)), atom(180)),
            list(
              atom('effects'),
              list(atom('font'), list(atom('size'), atom('1.27'), atom('1.27'))),
              list(atom('justify'), atom('right')),
            ),
            list(atom('uuid'), str(pin.uuid)),
          ),
        ),
        list(
          atom('instances'),
          list(
            atom('project'),
            str('dockflow'),
            list(
              atom('path'),
              str(`/${schematic.uuid}`),
              list(atom('page'), str(sheet.page ?? '2')),
            ),
          ),
        ),
      ),
    ),
    ...schematic.graphics.map(graphicToSexpr),
    ...schematic.preserved,
    list(atom('sheet_instances'), list(atom('path'), str('/'), list(atom('page'), str('1')))),
    list(atom('embedded_fonts'), atom('no')),
  );
  return `${serializeSexpr(root)}\n`;
}

/** Next free reference for a prefix, e.g. R → R3. */
export function nextReference(schematic: Schematic, prefix: string): string {
  const used = new Set(schematic.symbols.map((symbol) => symbol.reference));
  let index = 1;
  while (used.has(`${prefix}${index}`)) index++;
  return `${prefix}${index}`;
}
