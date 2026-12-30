/**
 * Board setup engine (slice 9, .agents/plans/kicad-editor.md §2.2/§9):
 * copper/technical layer sets, physical stackup with fab presets, net
 * classes with pattern + membership assignment, global design-rule
 * constraints, predefined sizes, per-field unit parsing, expanded DRC
 * (net-class clearance, hole/annular/edge/silk/text/diff-pair checks,
 * severity config + exclusions, text/JSON/HTML report), connectivity
 * summary and board statistics. Pure functions over the board model;
 * the server exposes them as `kicad.setup.*` (auto-MCP) and the PCB
 * editor echoes the same engine locally for its Setup section.
 */

const dielectric = (
  name: string,
  thicknessMm: number,
  material = 'FR4',
  epsilonR = 4.5,
): StackupEntry => ({
  kind: 'dielectric',
  name,
  material,
  thicknessMm,
  epsilonR,
  lossTangent: 0.02,
});

const mask = (name: string): StackupEntry => ({
  kind: 'mask',
  name,
  material: 'Solder mask',
  thicknessMm: 0.01,
  epsilonR: 3.5,
});

function stackupOf(entries: StackupEntry[], finish = 'HASL'): BoardStackup {
  return {
    entries,
    copperFinish: finish,
    maskColour: 'Green',
    silkColour: 'White',
    edgePlating: false,
    castellated: false,
  };
}

export type CopperLayerType = 'signal' | 'power' | 'mixed' | 'jumper';

export type LengthUnit = 'mm' | 'mil' | 'inch';

export interface StackupEntry {
  kind: 'copper' | 'dielectric' | 'mask' | 'silk' | 'paste';
  name: string;
  material?: string | undefined;
  thicknessMm: number;
  epsilonR?: number | undefined;
  lossTangent?: number | undefined;
  colour?: string | undefined;
}

export interface BoardStackup {
  entries: StackupEntry[];
  copperFinish: string;
  maskColour: string;
  silkColour: string;
  edgePlating: boolean;
  castellated: boolean;
}

export interface NetClass {
  name: string;
  clearance: number;
  trackWidth: number;
  viaDiameter: number;
  viaDrill: number;
  diffPairWidth: number;
  diffPairGap: number;
  colour?: string | undefined;
  /** Slice 36 net-class visibility; absent = visible. */
  visible?: boolean | undefined;
  priority: number;
  patterns: string[];
  members: string[];
}

export interface GlobalConstraints {
  minClearance: number;
  minTrackWidth: number;
  minViaDiameter: number;
  minViaDrill: number;
  minAnnularRing: number;
  holeToHole: number;
  copperToEdge: number;
  silkClearance: number;
  minTextHeight: number;
  minTextThickness: number;
  maxDiffPairSkewMm: number;
}

export interface BoardDesignSetup {
  copperLayers: number;
  layerTypes: Record<string, CopperLayerType>;
  userLayerNames: Record<string, string>;
  disabledTechnicalLayers: string[];
  stackup: BoardStackup;
  netClasses: NetClass[];
  constraints: GlobalConstraints;
  predefinedTrackWidths: number[];
  predefinedViaSizes: Array<{ diameter: number; drill: number }>;
  predefinedDiffPairs: Array<{ width: number; gap: number }>;
  units: LengthUnit;
  origin: [number, number];
  auxOrigin: [number, number];
  gridOrigin: [number, number];
  /** Slice 33 appearance/grid data; absent = defaults (board-appearance). */
  appearance?: BoardAppearance | undefined;
  layerPresets?: LayerPreset[] | undefined;
  grid?: BoardGrid | undefined;
  /** Slice 35 `.kicad_dru` custom design rules text; absent = none. */
  customRules?: string | undefined;
  /** Slice 36 teardrop/tuning/via-protection settings; absent = defaults. */
  designRules?: DesignRuleSettings | undefined;
}

export interface TeardropShape {
  enabled: boolean;
  pads: boolean;
  vias: boolean;
  /** Teardrop length as a multiple of the pad/via radius. */
  lengthRatio: number;
  /** Teardrop width at the pad as a multiple of the pad/via diameter. */
  widthRatio: number;
  maxLengthMm: number;
  curved: boolean;
}

export interface TuningProfile {
  name: string;
  netClasses: string[];
  defaultDelayPsPerMm: number;
  layerDelayPsPerMm: Record<string, number>;
}

export interface ViaProtectionSide {
  tenting: boolean;
  covering: boolean;
  plugging: boolean;
  filling: boolean;
}

export interface DesignRuleSettings {
  teardrops: TeardropShape & {
    perNetClass: Record<string, Partial<TeardropShape>>;
    /** `REF.pad` → on/off, beats per-class and global. */
    perPad: Record<string, boolean>;
    /** Via uuid → on/off, beats per-class and global. */
    perVia: Record<string, boolean>;
  };
  tuningProfiles: TuningProfile[];
  viaProtection: {
    front: ViaProtectionSide;
    back: ViaProtectionSide;
    perNetClass: Record<
      string,
      { front?: Partial<ViaProtectionSide>; back?: Partial<ViaProtectionSide> }
    >;
  };
}

export interface BoardAppearance {
  themeId: string;
  customColours: Record<string, string>;
  opacity: Record<string, number>;
  highContrast: boolean;
  soloLayer: string | null;
  favourites: string[];
}

export interface LayerPreset {
  name: string;
  visible: string[];
}

export interface BoardGrid {
  presetId: string;
  xMm: number;
  yMm: number;
  magnetic: { pads: boolean; trackEnds: boolean; graphics: boolean; origin: boolean };
}

export const TECHNICAL_LAYERS = DEFAULT_LAYERS.filter((layer) => !layer.name.endsWith('.Cu')).map(
  (layer) => layer.name,
);

export function copperLayerNames(count: number): string[] {
  const clamped = Math.min(32, Math.max(1, Math.round(count)));
  if (clamped === 1) return ['F.Cu'];
  const names = ['F.Cu'];
  for (let i = 1; i <= clamped - 2; i++) names.push(`In${i}.Cu`);
  names.push('B.Cu');
  return names;
}

/** KiCad layer ids: F.Cu 0, B.Cu 2, In1.Cu 4, In2.Cu 6, … In30.Cu 62. */
export function copperLayerId(name: string): number {
  if (name === 'F.Cu') return 0;
  if (name === 'B.Cu') return 2;
  const inner = /^In(\d+)\.Cu$/.exec(name);
  return inner ? 2 + 2 * Number(inner[1]) : 0;
}

export function boardLayersForSetup(setup: BoardDesignSetup): BoardLayer[] {
  const copper = copperLayerNames(setup.copperLayers).map((name) => ({
    id: copperLayerId(name),
    name,
    type: setup.layerTypes[name] ?? 'signal',
  }));
  const technical = DEFAULT_LAYERS.filter(
    (layer) => !layer.name.endsWith('.Cu') && !setup.disabledTechnicalLayers.includes(layer.name),
  );
  return [...copper, ...technical];
}

const copper = (name: string, thicknessMm = 0.035): StackupEntry => ({
  kind: 'copper',
  name,
  material: 'Copper',
  thicknessMm,
});
const dielectric = (
  name: string,
  thicknessMm: number,
  material = 'FR4',
  epsilonR = 4.5,
): StackupEntry => ({
  kind: 'dielectric',
  name,
  material,
  thicknessMm,
  epsilonR,
  lossTangent: 0.02,
});
const mask = (name: string): StackupEntry => ({
  kind: 'mask',
  name,
  material: 'Solder mask',
  thicknessMm: 0.01,
  epsilonR: 3.5,
});

export interface StackupPreset {
  id: string;
  name: string;
  copperLayers: number;
  stackup: BoardStackup;
}

function stackupOf(entries: StackupEntry[], finish = 'HASL'): BoardStackup {
  return {
    entries,
    copperFinish: finish,
    maskColour: 'Green',
    silkColour: 'White',
    edgePlating: false,
    castellated: false,
  };
}

export const STACKUP_PRESETS: StackupPreset[] = [
  {
    id: '2l-1.6',
    name: '2-layer 1.6mm FR4',
    copperLayers: 2,
    stackup: stackupOf([
      mask('F.Mask'),
      copper('F.Cu'),
      dielectric('Core', 1.51),
      copper('B.Cu'),
      mask('B.Mask'),
    ]),
  },
  {
    id: '2l-0.8',
    name: '2-layer 0.8mm FR4',
    copperLayers: 2,
    stackup: stackupOf([
      mask('F.Mask'),
      copper('F.Cu'),
      dielectric('Core', 0.71),
      copper('B.Cu'),
      mask('B.Mask'),
    ]),
  },
  {
    id: '4l-1.6',
    name: '4-layer 1.6mm impedance (JLC-style)',
    copperLayers: 4,
    stackup: stackupOf(
      [
        mask('F.Mask'),
        copper('F.Cu'),
        dielectric('Prepreg', 0.21, 'PP-2116', 4.2),
        copper('In1.Cu'),
        dielectric('Core', 1.02),
        copper('In2.Cu'),
        dielectric('Prepreg', 0.21, 'PP-2116', 4.2),
        copper('B.Cu'),
        mask('B.Mask'),
      ],
      'ENIG',
    ),
  },
  {
    id: '6l-1.6',
    name: '6-layer 1.6mm impedance',
    copperLayers: 6,
    stackup: stackupOf(
      [
        mask('F.Mask'),
        copper('F.Cu'),
        dielectric('Prepreg', 0.12, 'PP-1067', 4.1),
        copper('In1.Cu'),
        dielectric('Core', 0.465),
        copper('In2.Cu'),
        dielectric('Prepreg', 0.2, 'PP-2116', 4.2),
        copper('In3.Cu'),
        dielectric('Core', 0.465),
        copper('In4.Cu'),
        dielectric('Prepreg', 0.12, 'PP-1067', 4.1),
        copper('B.Cu'),
        mask('B.Mask'),
      ],
      'ENIG',
    ),
  },
];

export function stackupThicknessMm(stackup: BoardStackup): number {
  return stackup.entries.reduce((sum, entry) => sum + entry.thicknessMm, 0);
}

export function defaultNetClass(name = 'Default'): NetClass {
  return {
    name,
    clearance: 0.2,
    trackWidth: 0.25,
    viaDiameter: 0.6,
    viaDrill: 0.3,
    diffPairWidth: 0.2,
    diffPairGap: 0.2,
    priority: 0,
    patterns: [],
    members: [],
  };
}

export function defaultBoardDesignSetup(): BoardDesignSetup {
  const preset = STACKUP_PRESETS[0] as StackupPreset;
  return {
    copperLayers: 2,
    layerTypes: {},
    userLayerNames: {},
    disabledTechnicalLayers: [],
    stackup: structuredClone(preset.stackup),
    netClasses: [defaultNetClass()],
    constraints: {
      minClearance: 0.15,
      minTrackWidth: 0.15,
      minViaDiameter: 0.45,
      minViaDrill: 0.2,
      minAnnularRing: 0.1,
      holeToHole: 0.25,
      copperToEdge: 0.3,
      silkClearance: 0.15,
      minTextHeight: 0.8,
      minTextThickness: 0.12,
      maxDiffPairSkewMm: 0.5,
    },
    predefinedTrackWidths: [0.15, 0.2, 0.25, 0.3, 0.5, 0.75, 1, 1.5, 2],
    predefinedViaSizes: [
      { diameter: 0.45, drill: 0.2 },
      { diameter: 0.6, drill: 0.3 },
      { diameter: 0.8, drill: 0.4 },
      { diameter: 1, drill: 0.5 },
    ],
    predefinedDiffPairs: [
      { width: 0.15, gap: 0.15 },
      { width: 0.2, gap: 0.2 },
      { width: 0.25, gap: 0.2 },
    ],
    units: 'mm',
    origin: [0, 0],
    auxOrigin: [0, 0],
    gridOrigin: [0, 0],
  };
}

export function applyStackupPreset(setup: BoardDesignSetup, presetId: string): BoardDesignSetup {
  const preset = STACKUP_PRESETS.find((entry) => entry.id === presetId);
  if (!preset) throw new Error(`Unknown stackup preset ${presetId}`);
  return {
    ...setup,
    copperLayers: preset.copperLayers,
    stackup: structuredClone(preset.stackup),
  };
}

export function validateBoardDesignSetup(setup: BoardDesignSetup): string[] {
  const problems: string[] = [];
  if (setup.copperLayers < 1 || setup.copperLayers > 32)
    problems.push('Copper layer count must be 1–32');
  const stackCopper = setup.stackup.entries.filter((entry) => entry.kind === 'copper').length;
  if (stackCopper !== setup.copperLayers)
    problems.push(`Stackup has ${stackCopper} copper entries for ${setup.copperLayers} layers`);
  for (const entry of setup.stackup.entries)
    if (!(entry.thicknessMm > 0))
      problems.push(`Stackup entry ${entry.name} thickness must be > 0`);
  const names = new Set<string>();
  for (const netClass of setup.netClasses) {
    if (names.has(netClass.name)) problems.push(`Duplicate net class ${netClass.name}`);
    names.add(netClass.name);
    if (netClass.viaDrill >= netClass.viaDiameter)
      problems.push(`Net class ${netClass.name} via drill must be smaller than via diameter`);
    if (netClass.clearance < setup.constraints.minClearance)
      problems.push(
        `Net class ${netClass.name} clearance ${netClass.clearance}mm below global minimum ${setup.constraints.minClearance}mm`,
      );
  }
  if (!names.has('Default')) problems.push('A Default net class is required');
  for (const layer of setup.disabledTechnicalLayers)
    if (!TECHNICAL_LAYERS.includes(layer)) problems.push(`Unknown technical layer ${layer}`);
  return problems;
}

/** Parse a per-field length: `0.2mm`, `8mil`, `0.01in`, `0.01"`, bare = fallback unit. */
export function parseLengthMm(text: string, fallbackUnit: LengthUnit = 'mm'): number {
  const match = /^\s*(-?\d+(?:\.\d+)?)\s*(mm|mil|in|inch|")?\s*$/i.exec(text);
  if (!match) throw new Error(`Cannot parse length "${text}" (use e.g. 0.2mm, 8mil, 0.01in)`);
  const value = Number(match[1]);
  const unit = (match[2]?.toLowerCase() ?? fallbackUnit) as string;
  if (unit === 'mil') return value * 0.0254;
  if (unit === 'in' || unit === 'inch' || unit === '"') return value * 25.4;
  return value;
}

export function formatLength(mm: number, unit: LengthUnit): string {
  if (unit === 'mil') return `${(mm / 0.0254).toFixed(1)}mil`;
  if (unit === 'inch') return `${(mm / 25.4).toFixed(4)}in`;
  return `${mm.toFixed(3)}mm`;
}

/** Glob match for net-class patterns: `*` any run, `?` one char, case-insensitive. */
export function netPatternMatches(pattern: string, net: string): boolean {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`^${escaped.replace(/\*/g, '.*').replace(/\?/g, '.')}$`, 'i');
  return regex.test(net);
}

/** Membership beats pattern; higher priority wins; Default is the floor. */
export function resolveNetClass(setup: BoardDesignSetup, net: string): NetClass {
  const byPriority = [...setup.netClasses].sort((a, b) => b.priority - a.priority);
  const member = byPriority.find((netClass) => netClass.members.includes(net));
  if (member) return member;
  const patterned = byPriority.find((netClass) =>
    netClass.patterns.some((pattern) => netPatternMatches(pattern, net)),
  );
  if (patterned) return patterned;
  return setup.netClasses.find((netClass) => netClass.name === 'Default') ?? defaultNetClass();
}

export function effectiveClearanceMm(setup: BoardDesignSetup, netA: string, netB: string): number {
  return Math.max(
    setup.constraints.minClearance,
    resolveNetClass(setup, netA).clearance,
    resolveNetClass(setup, netB).clearance,
  );
}

export function netTrackLengthMm(board: Board, netId: number): number {
  return board.tracks
    .filter((track) => track.netId === netId)
    .reduce(
      (sum, track) =>
        sum + Math.hypot(track.end[0] - track.start[0], track.end[1] - track.start[1]),
      0,
    );
}

export interface DiffPair {
  base: string;
  positive: string;
  negative: string;
  positiveLengthMm: number;
  negativeLengthMm: number;
  skewMm: number;
}

/** Pairs by `_P/_N`, `+/-`, `_DP/_DN` suffix conventions. */
export function diffPairs(board: Board): DiffPair[] {
  const byName = new Map(board.nets.map((net) => [net.name, net.id]));
  const pairs: DiffPair[] = [];
  const seen = new Set<string>();
  for (const net of board.nets) {
    const match = /^(.*?)(_P|\+|_DP)$/.exec(net.name);
    if (!match) continue;
    const base = match[1] as string;
    const negativeName =
      match[2] === '+' ? `${base}-` : match[2] === '_DP' ? `${base}_DN` : `${base}_N`;
    const negativeId = byName.get(negativeName);
    if (negativeId === undefined || seen.has(base)) continue;
    seen.add(base);
    const positiveLengthMm = netTrackLengthMm(board, net.id);
    const negativeLengthMm = netTrackLengthMm(board, negativeId);
    pairs.push({
      base,
      positive: net.name,
      negative: negativeName,
      positiveLengthMm,
      negativeLengthMm,
      skewMm: Math.abs(positiveLengthMm - negativeLengthMm),
    });
  }
  return pairs;
}

export interface BoardStatistics {
  footprints: number;
  pads: number;
  tracks: number;
  vias: number;
  zones: number;
  nets: number;
  drillCount: number;
  drillSizesMm: number[];
  outlineAreaMm2: number | null;
  copperLayers: number;
  trackLengthMm: number;
  unrouted: number;
  connectivityPercent: number;
}

export function outlineBounds(board: Board): [number, number, number, number] | null {
  const outline = board.graphics.filter((graphic) => graphic.layer === 'Edge.Cuts');
  if (outline.length === 0) return null;
  const xs = outline.flatMap((graphic) => [graphic.start[0], graphic.end[0]]);
  const ys = outline.flatMap((graphic) => [graphic.start[1], graphic.end[1]]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

export function connectivitySummary(board: Board): {
  unrouted: number;
  totalConnections: number;
  percent: number;
} {
  const unrouted = ratsnest(board).length;
  // Total pad-to-pad connections a fully routed board needs: pads per net − 1.
  const padsPerNet = new Map<number, number>();
  for (const footprint of board.footprints)
    for (const pad of footprint.pads)
      if (pad.netId) padsPerNet.set(pad.netId, (padsPerNet.get(pad.netId) ?? 0) + 1);
  const totalConnections = [...padsPerNet.values()].reduce(
    (sum, count) => sum + Math.max(0, count - 1),
    0,
  );
  const percent =
    totalConnections === 0
      ? 100
      : Math.max(0, Math.min(100, ((totalConnections - unrouted) / totalConnections) * 100));
  return { unrouted, totalConnections, percent };
}

export function boardStatistics(board: Board): BoardStatistics {
  const bounds = outlineBounds(board);
  const drills = [
    ...board.vias.map((via) => via.drill),
    ...board.footprints.flatMap((footprint) =>
      footprint.pads.flatMap((pad) => (pad.drill ? [pad.drill] : [])),
    ),
  ];
  const connectivity = connectivitySummary(board);
  return {
    footprints: board.footprints.length,
    pads: board.footprints.reduce((sum, footprint) => sum + footprint.pads.length, 0),
    tracks: board.tracks.length,
    vias: board.vias.length,
    zones: board.zones.length,
    nets: board.nets.filter((net) => net.id !== 0).length,
    drillCount: drills.length,
    drillSizesMm: [...new Set(drills.map((drill) => Math.round(drill * 1000) / 1000))].sort(
      (a, b) => a - b,
    ),
    outlineAreaMm2: bounds ? (bounds[2] - bounds[0]) * (bounds[3] - bounds[1]) : null,
    copperLayers: board.layers.filter((layer) => layer.name.endsWith('.Cu')).length,
    trackLengthMm: board.tracks.reduce(
      (sum, track) =>
        sum + Math.hypot(track.end[0] - track.start[0], track.end[1] - track.start[1]),
      0,
    ),
    unrouted: connectivity.unrouted,
    connectivityPercent: connectivity.percent,
  };
}

/** KiCad `(setup (stackup …))` s-expression for the physical stackup. */
export function serializeStackup(stackup: BoardStackup): string {
  const f = formatNumber;
  const node = list(
    atom('setup'),
    list(
      atom('stackup'),
      ...stackup.entries.map((entry) =>
        list(
          atom('layer'),
          str(entry.name),
          list(atom('type'), str(entry.kind)),
          ...(entry.material ? [list(atom('material'), str(entry.material))] : []),
          list(atom('thickness'), atom(f(entry.thicknessMm))),
          ...(entry.epsilonR !== undefined
            ? [list(atom('epsilon_r'), atom(f(entry.epsilonR)))]
            : []),
          ...(entry.lossTangent !== undefined
            ? [list(atom('loss_tangent'), atom(f(entry.lossTangent)))]
            : []),
        ),
      ),
      list(atom('copper_finish'), str(stackup.copperFinish)),
      list(atom('dielectric_constraints'), atom('no')),
      list(atom('edge_connector'), atom(stackup.castellated ? 'yes' : 'none')),
      list(atom('castellated_pads'), atom(stackup.castellated ? 'yes' : 'no')),
      list(atom('edge_plating'), atom(stackup.edgePlating ? 'yes' : 'no')),
    ),
    list(atom('pad_to_mask_clearance'), atom(0)),
  );
  return serializeSexpr(node);
}

export function parseStackup(text: string): BoardStackup {
  const root = parseSexpr(text);
  const setupNode = headOf(root) === 'setup' ? root : childList(root, 'setup');
  const stackupNode = setupNode ? childList(setupNode, 'stackup') : undefined;
  if (!stackupNode) throw new Error('No (setup (stackup …)) node found');
  const num = (node: SList | undefined, index: number) =>
    Number(node && scalarAt(node, index)) || 0;
  const entries: StackupEntry[] = childLists(stackupNode, 'layer').map((layer) => {
    const kind = (scalarAt(childList(layer, 'type') ?? layer, 1) ??
      'dielectric') as StackupEntry['kind'];
    const epsilonR = childList(layer, 'epsilon_r');
    const lossTangent = childList(layer, 'loss_tangent');
    return {
      kind: ['copper', 'dielectric', 'mask', 'silk', 'paste'].includes(kind) ? kind : 'dielectric',
      name: scalarAt(layer, 1) ?? '',
      ...(scalarAt(childList(layer, 'material') ?? layer, 1)
        ? { material: scalarAt(childList(layer, 'material') as SList, 1) as string }
        : {}),
      thicknessMm: num(childList(layer, 'thickness'), 1),
      ...(epsilonR ? { epsilonR: num(epsilonR, 1) } : {}),
      ...(lossTangent ? { lossTangent: num(lossTangent, 1) } : {}),
    };
  });
  const yes = (head: string) => scalarAt(childList(stackupNode, head) ?? stackupNode, 1) === 'yes';
  return {
    entries,
    copperFinish: scalarAt(childList(stackupNode, 'copper_finish') ?? stackupNode, 1) ?? 'None',
    maskColour: 'Green',
    silkColour: 'White',
    edgePlating: yes('edge_plating'),
    castellated: yes('castellated_pads'),
  };
}
