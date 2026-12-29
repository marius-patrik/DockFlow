/**
 * Board appearance engine (slice 33, .agents/notes/plans/kicad-board-setup.md):
 * colour themes with JSON import/export, per-layer opacity/solo/
 * high-contrast display resolution, layer presets/favourites, grid
 * presets and magnetic-point snapping, stackup entry editing.
 * Pure functions; server exposes them as `kicad.setup.*` (auto-MCP),
 * the PCB editor echoes the same engine locally.
 */
import { type Board, LAYER_COLOURS, padPosition } from './board';
import {
  type BoardAppearance,
  type BoardDesignSetup,
  type BoardGrid,
  boardLayersForSetup,
  copperLayerNames,
  type LayerPreset,
  type StackupEntry,
  TECHNICAL_LAYERS,
} from './board-setup';

export interface BoardTheme {
  id: string;
  name: string;
  colours: Record<string, string>;
}

const inner = (hexes: string[]) =>
  Object.fromEntries(hexes.map((hex, index) => [`In${index + 1}.Cu`, hex]));

export const BOARD_THEMES: BoardTheme[] = [
  { id: 'kicad-default', name: 'KiCad default', colours: { ...LAYER_COLOURS } },
  {
    id: 'dark',
    name: 'Dark',
    colours: {
      'F.Cu': '#e05555',
      'B.Cu': '#5b8def',
      ...inner(['#3fae6a', '#c9a227', '#9b59d0', '#2aa8a0']),
      'F.SilkS': '#f0f0f0',
      'B.SilkS': '#aab4c0',
      'Edge.Cuts': '#ffd166',
      'F.Mask': '#8e44ad',
      'B.Mask': '#6c3483',
      'F.Paste': '#b0b0b0',
      'B.Paste': '#909090',
      'F.CrtYd': '#e08ac0',
      'B.CrtYd': '#b06a98',
      'F.Fab': '#d8c468',
      'B.Fab': '#b09a4a',
    },
  },
  {
    id: 'light',
    name: 'Light',
    colours: {
      'F.Cu': '#b02020',
      'B.Cu': '#2050b0',
      ...inner(['#207040', '#907000', '#7020a0', '#007070']),
      'F.SilkS': '#222222',
      'B.SilkS': '#555555',
      'Edge.Cuts': '#b8860b',
      'F.Mask': '#7a2d8b',
      'B.Mask': '#5b2d8b',
      'F.Paste': '#666666',
      'B.Paste': '#888888',
      'F.CrtYd': '#c05090',
      'B.CrtYd': '#905070',
      'F.Fab': '#a08a20',
      'B.Fab': '#807020',
    },
  },
  {
    id: 'high-contrast',
    name: 'High contrast',
    colours: {
      'F.Cu': '#ff0000',
      'B.Cu': '#0055ff',
      ...inner(['#00aa00', '#ffaa00', '#cc00cc', '#00aaaa']),
      'F.SilkS': '#ffffff',
      'B.SilkS': '#cccccc',
      'Edge.Cuts': '#ffff00',
      'F.Mask': '#aa00aa',
      'B.Mask': '#770077',
      'F.Paste': '#dddddd',
      'B.Paste': '#bbbbbb',
      'F.CrtYd': '#ff66cc',
      'B.CrtYd': '#cc4499',
      'F.Fab': '#ffee66',
      'B.Fab': '#ccbb44',
    },
  },
  {
    id: 'colourblind-safe',
    name: 'Colourblind-safe',
    colours: {
      'F.Cu': '#e69f00',
      'B.Cu': '#0072b2',
      ...inner(['#009e73', '#f0e442', '#cc79a7', '#56b4e9']),
      'F.SilkS': '#f5f5f5',
      'B.SilkS': '#b8c0c8',
      'Edge.Cuts': '#d55e00',
      'F.Mask': '#9467bd',
      'B.Mask': '#6b4c8a',
      'F.Paste': '#a0a0a0',
      'B.Paste': '#808080',
      'F.CrtYd': '#e8a0c8',
      'B.CrtYd': '#b878a0',
      'F.Fab': '#d8d8a0',
      'B.Fab': '#a8a878',
    },
  },
];

export const COPPER_FINISHES = [
  'HASL',
  'Lead-free HASL',
  'ENIG',
  'ENEPIG',
  'OSP',
  'Immersion silver',
  'Immersion tin',
  'Hard gold',
  'None',
];
export const MASK_COLOURS = [
  'Green',
  'Red',
  'Blue',
  'Black',
  'White',
  'Yellow',
  'Purple',
  'Matte black',
  'Matte green',
];
export const SILK_COLOURS = ['White', 'Black', 'Yellow', 'Grey', 'None'];

const HEX = /^#[0-9a-f]{6}$/i;
const clamp01 = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 1));

export function defaultAppearance(): BoardAppearance {
  return {
    themeId: 'kicad-default',
    customColours: {},
    opacity: {},
    highContrast: false,
    soloLayer: null,
    favourites: [],
  };
}

export function normalizeAppearance(input: Partial<BoardAppearance> | undefined): BoardAppearance {
  const base = defaultAppearance();
  if (!input || typeof input !== 'object') return base;
  const colours: Record<string, string> = {};
  for (const [layer, hex] of Object.entries(input.customColours ?? {}))
    if (typeof hex === 'string' && HEX.test(hex)) colours[layer] = hex.toLowerCase();
  const opacity: Record<string, number> = {};
  for (const [layer, value] of Object.entries(input.opacity ?? {}))
    if (typeof value === 'number') opacity[layer] = clamp01(value);
  return {
    themeId:
      BOARD_THEMES.some((theme) => theme.id === input.themeId) || input.themeId === 'custom'
        ? (input.themeId as string)
        : base.themeId,
    customColours: colours,
    opacity,
    highContrast: input.highContrast === true,
    soloLayer: typeof input.soloLayer === 'string' && input.soloLayer ? input.soloLayer : null,
    favourites: Array.isArray(input.favourites)
      ? [...new Set(input.favourites.filter((entry) => typeof entry === 'string'))]
      : [],
  };
}

export function defaultGrid(): BoardGrid {
  return {
    presetId: '0.25mm',
    xMm: 0.25,
    yMm: 0.25,
    magnetic: { pads: true, trackEnds: true, graphics: true, origin: true },
  };
}

export const GRID_PRESETS = [
  ...[0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5].map((mm) => ({
    id: `${mm}mm`,
    name: `${mm} mm`,
    xMm: mm,
    yMm: mm,
  })),
  ...[1, 5, 10, 25, 50, 100].map((mil) => ({
    id: `${mil}mil`,
    name: `${mil} mil`,
    xMm: mil * 0.0254,
    yMm: mil * 0.0254,
  })),
];

export function normalizeGrid(input: Partial<BoardGrid> | undefined): BoardGrid {
  const base = defaultGrid();
  if (!input || typeof input !== 'object') return base;
  const preset = GRID_PRESETS.find((entry) => entry.id === input.presetId);
  const positive = (value: unknown, fallback: number) =>
    typeof value === 'number' && value > 0 && value <= 100 ? value : fallback;
  return {
    presetId: preset ? preset.id : 'custom',
    xMm: positive(input.xMm, preset?.xMm ?? base.xMm),
    yMm: positive(input.yMm, preset?.yMm ?? base.yMm),
    magnetic: {
      pads: input.magnetic?.pads !== false,
      trackEnds: input.magnetic?.trackEnds !== false,
      graphics: input.magnetic?.graphics !== false,
      origin: input.magnetic?.origin !== false,
    },
  };
}

export function themeColours(setup: BoardDesignSetup): Record<string, string> {
  const appearance = normalizeAppearance(setup.appearance);
  const theme =
    BOARD_THEMES.find((entry) => entry.id === appearance.themeId) ??
    (BOARD_THEMES[0] as BoardTheme);
  return { ...LAYER_COLOURS, ...theme.colours, ...appearance.customColours };
}

export interface LayerDisplay {
  visible: boolean;
  opacity: number;
  colour: string;
}

/** Solo wins; disabled technical layers hide; high-contrast greys inactive. */
export function resolveLayerDisplay(
  setup: BoardDesignSetup,
  layer: string,
  options: { hidden?: ReadonlySet<string> | string[]; activeLayer?: string } = {},
): LayerDisplay {
  const appearance = normalizeAppearance(setup.appearance);
  const hidden = options.hidden instanceof Set ? options.hidden : new Set(options.hidden ?? []);
  const colour = themeColours(setup)[layer] ?? '#888888';
  if (setup.disabledTechnicalLayers.includes(layer)) return { visible: false, opacity: 0, colour };
  if (appearance.soloLayer) {
    const visible = layer === appearance.soloLayer;
    return { visible, opacity: visible ? clamp01(appearance.opacity[layer] ?? 1) : 0, colour };
  }
  if (hidden.has(layer)) return { visible: false, opacity: 0, colour };
  const base = clamp01(appearance.opacity[layer] ?? 1);
  if (appearance.highContrast && options.activeLayer && layer !== options.activeLayer)
    return { visible: true, opacity: Math.min(base, 0.25), colour: '#6b7280' };
  return { visible: true, opacity: base, colour };
}

export function builtinLayerPresets(setup: BoardDesignSetup): LayerPreset[] {
  const copper = copperLayerNames(setup.copperLayers);
  const all = boardLayersForSetup(setup).map((layer) => layer.name);
  return [
    { name: 'All layers', visible: all },
    { name: 'Copper only', visible: copper },
    { name: 'Outer copper', visible: copper.filter((name) => name === 'F.Cu' || name === 'B.Cu') },
    { name: 'Inner copper', visible: copper.filter((name) => name.startsWith('In')) },
    {
      name: 'Technical',
      visible: TECHNICAL_LAYERS.filter((name) => !setup.disabledTechnicalLayers.includes(name)),
    },
    { name: 'Silkscreen', visible: ['F.SilkS', 'B.SilkS', 'Edge.Cuts'] },
    { name: 'Fabrication', visible: ['F.Fab', 'B.Fab', 'F.CrtYd', 'B.CrtYd', 'Edge.Cuts'] },
  ];
}

/** Hidden set for a preset over the setup's layer list. */
export function applyLayerPreset(setup: BoardDesignSetup, preset: LayerPreset): string[] {
  const visible = new Set(preset.visible);
  return boardLayersForSetup(setup)
    .map((layer) => layer.name)
    .filter((name) => !visible.has(name));
}

export function saveLayerPreset(
  setup: BoardDesignSetup,
  name: string,
  hidden: string[],
): BoardDesignSetup {
  const visible = boardLayersForSetup(setup)
    .map((layer) => layer.name)
    .filter((layer) => !hidden.includes(layer));
  const presets = (setup.layerPresets ?? []).filter((preset) => preset.name !== name);
  return { ...setup, layerPresets: [...presets, { name, visible }] };
}

export interface MagneticSnap {
  point: [number, number];
  kind: 'pad' | 'track-end' | 'graphic' | 'origin' | 'grid';
  label: string;
  distanceMm: number;
}

/** Nearest magnetic point within radius; pad > track end > graphic > origin. */
export function magneticSnap(
  board: Board,
  setup: BoardDesignSetup,
  point: [number, number],
  radiusMm = 1,
): MagneticSnap {
  const grid = normalizeGrid(setup.grid);
  const candidates: MagneticSnap[] = [];
  const add = (kind: MagneticSnap['kind'], label: string, target: [number, number]) => {
    const distanceMm = Math.hypot(target[0] - point[0], target[1] - point[1]);
    if (distanceMm <= radiusMm) candidates.push({ point: target, kind, label, distanceMm });
  };
  if (grid.magnetic.pads)
    for (const footprint of board.footprints)
      for (const pad of footprint.pads)
        add('pad', `${footprint.reference}.${pad.number}`, padPosition(footprint, pad));
  if (grid.magnetic.trackEnds)
    for (const track of board.tracks) {
      add('track-end', track.layer, track.start);
      add('track-end', track.layer, track.end);
    }
  if (grid.magnetic.graphics)
    for (const graphic of board.graphics) {
      add('graphic', graphic.layer, graphic.start);
      add('graphic', graphic.layer, graphic.end);
    }
  if (grid.magnetic.origin) {
    add('origin', 'board origin', setup.origin);
    add('origin', 'aux origin', setup.auxOrigin);
    add('origin', 'grid origin', setup.gridOrigin);
  }
  const priority = { pad: 0, 'track-end': 1, graphic: 2, origin: 3, grid: 4 } as const;
  candidates.sort((a, b) => priority[a.kind] - priority[b.kind] || a.distanceMm - b.distanceMm);
  if (candidates[0]) return candidates[0];
  const snapped: [number, number] = [
    setup.gridOrigin[0] + Math.round((point[0] - setup.gridOrigin[0]) / grid.xMm) * grid.xMm,
    setup.gridOrigin[1] + Math.round((point[1] - setup.gridOrigin[1]) / grid.yMm) * grid.yMm,
  ];
  return {
    point: snapped,
    kind: 'grid',
    label: `${grid.xMm}mm grid`,
    distanceMm: Math.hypot(snapped[0] - point[0], snapped[1] - point[1]),
  };
}

export function exportBoardTheme(setup: BoardDesignSetup, name = 'Custom'): string {
  return JSON.stringify(
    { format: 'dockflow-board-theme', version: 1, name, colours: themeColours(setup) },
    null,
    2,
  );
}

export function parseBoardTheme(text: string): BoardTheme {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Board theme is not valid JSON');
  }
  const record = parsed as { name?: unknown; colours?: unknown; colors?: unknown };
  const raw = (record.colours ?? record.colors) as Record<string, unknown> | undefined;
  if (!raw || typeof raw !== 'object') throw new Error('Board theme has no colours object');
  const colours: Record<string, string> = {};
  for (const [layer, hex] of Object.entries(raw))
    if (typeof hex === 'string' && HEX.test(hex)) colours[layer] = hex.toLowerCase();
  if (Object.keys(colours).length === 0)
    throw new Error('Board theme has no valid #rrggbb colours');
  return { id: 'custom', name: typeof record.name === 'string' ? record.name : 'Custom', colours };
}

export function applyBoardTheme(setup: BoardDesignSetup, theme: BoardTheme): BoardDesignSetup {
  return {
    ...setup,
    appearance: {
      ...normalizeAppearance(setup.appearance),
      themeId: theme.id,
      customColours: { ...theme.colours },
    },
  };
}

/** Edit one stackup entry; thickness/epsilon clamped positive. */
export function updateStackupEntry(
  setup: BoardDesignSetup,
  index: number,
  patch: Partial<StackupEntry>,
): BoardDesignSetup {
  const entries = setup.stackup.entries.map((entry, entryIndex) => {
    if (entryIndex !== index) return entry;
    const next = { ...entry, ...patch, kind: entry.kind };
    if (!(next.thicknessMm > 0)) next.thicknessMm = entry.thicknessMm;
    if (next.epsilonR !== undefined && !(next.epsilonR > 0)) next.epsilonR = entry.epsilonR;
    return next;
  });
  return { ...setup, stackup: { ...setup.stackup, entries } };
}

/** Insert dielectric+copper before the bottom mask; copper count +1. */
export function addStackupCopperLayer(setup: BoardDesignSetup): BoardDesignSetup {
  if (setup.copperLayers >= 32) throw new Error('Copper layer count is already 32');
  const entries = [...setup.stackup.entries];
  const insertAt = Math.max(0, entries.length - 1);
  entries.splice(
    insertAt,
    0,
    {
      kind: 'dielectric',
      name: 'Prepreg',
      material: 'FR4',
      thicknessMm: 0.2,
      epsilonR: 4.5,
      lossTangent: 0.02,
    },
    {
      kind: 'copper',
      name: `In${setup.copperLayers - 1}.Cu`,
      material: 'Copper',
      thicknessMm: 0.035,
    },
  );
  return { ...setup, copperLayers: setup.copperLayers + 1, stackup: { ...setup.stackup, entries } };
}

export function removeStackupEntry(setup: BoardDesignSetup, index: number): BoardDesignSetup {
  const entry = setup.stackup.entries[index];
  if (!entry) throw new Error(`No stackup entry ${index}`);
  if (entry.kind === 'copper')
    throw new Error('Copper entries are removed by lowering the copper layer count');
  return {
    ...setup,
    stackup: { ...setup.stackup, entries: setup.stackup.entries.filter((_, i) => i !== index) },
  };
}
