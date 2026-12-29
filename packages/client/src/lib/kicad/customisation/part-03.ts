/** Part 3 of 4 — split from ../customisation.ts; entry re-exports all parts. */
import type { PcbEditorId } from './part-01';
import type { KeymapPreset, ResolvedBinding } from './part-02';
import { PCB_COMMANDS, validateBinding } from './part-02';

/** Resolve the full keymap: preset defaults with user overrides on top. */
export function resolveKeymap(
  preset: KeymapPreset,
  overrides: Record<string, string> = {},
): ResolvedBinding[] {
  return PCB_COMMANDS.map((command) => {
    const override = overrides[command.id];
    if (override !== undefined) {
      return {
        commandId: command.id,
        label: command.label,
        editor: command.editor,
        binding: validateBinding(override) ? override : '',
        source: override === '' ? ('unbound' as const) : ('override' as const),
      };
    }
    const binding = preset === 'kicad' ? command.kicadBinding : command.dockflowBinding;
    return {
      commandId: command.id,
      label: command.label,
      editor: command.editor,
      binding,
      source: binding === '' ? ('unbound' as const) : ('preset' as const),
    };
  });
}

export interface KeymapConflict {
  binding: string;
  editor: PcbEditorId;
  commandIds: string[];
}

/**
 * Conflicts are per editor: two commands sharing a binding conflict
 * when they live in the same editor, or when either is global (a
 * global binding is live in every editor). The same key in two
 * different sub-editors is intentional KiCad behaviour.
 */
export function findKeymapConflicts(resolved: ResolvedBinding[]): KeymapConflict[] {
  const conflicts: KeymapConflict[] = [];
  const bound = resolved.filter((entry) => entry.binding !== '');
  for (let i = 0; i < bound.length; i++) {
    for (let j = i + 1; j < bound.length; j++) {
      const a = bound[i]!;
      const b = bound[j]!;
      if (a.binding !== b.binding) continue;
      if (a.editor !== b.editor && a.editor !== 'global' && b.editor !== 'global') continue;
      const editor = a.editor === 'global' ? b.editor : a.editor;
      const existing = conflicts.find(
        (conflict) => conflict.binding === a.binding && conflict.editor === editor,
      );
      if (existing) {
        for (const id of [a.commandId, b.commandId]) {
          if (!existing.commandIds.includes(id)) existing.commandIds.push(id);
        }
      } else {
        conflicts.push({ binding: a.binding, editor, commandIds: [a.commandId, b.commandId] });
      }
    }
  }
  return conflicts.sort((a, b) => a.binding.localeCompare(b.binding));
}

/* ------------------------------------------------------------------ */
/* Colour themes                                                       */
/* ------------------------------------------------------------------ */

export interface SchematicThemeColours {
  background: string;
  grid: string;
  wire: string;
  label: string;
  symbol: string;
  text: string;
  pin: string;
  junction: string;
  selection: string;
  error: string;
  warning: string;
}

export interface BoardThemeColours {
  background: string;
  grid: string;
  ratsnest: string;
  selection: string;
  text: string;
  layers: Record<string, string>;
}

export interface PcbTheme {
  id: string;
  label: string;
  kind: 'dark' | 'light' | 'high-contrast' | 'colourblind';
  schematic: SchematicThemeColours;
  board: BoardThemeColours;
}

/** Okabe–Ito colour-blind-safe palette. */
export const COLOURBLIND_PALETTE = [
  '#e69f00',
  '#56b4e9',
  '#009e73',
  '#f0e442',
  '#0072b2',
  '#d55e00',
  '#cc79a7',
  '#000000',
] as const;

export const layerSet = (colours: string[]): Record<string, string> => {
  const names = [
    'F.Cu',
    'B.Cu',
    'In1.Cu',
    'In2.Cu',
    'F.SilkS',
    'B.SilkS',
    'F.Mask',
    'B.Mask',
    'Edge.Cuts',
    'F.CrtYd',
    'B.CrtYd',
    'F.Fab',
    'B.Fab',
    'Dwgs.User',
    'Cmts.User',
  ];
  return Object.fromEntries(names.map((name, index) => [name, colours[index % colours.length]!]));
};

export const PCB_THEMES: PcbTheme[] = [
  {
    id: 'dockflow-dark',
    label: 'Dockflow Dark',
    kind: 'dark',
    schematic: {
      background: '#14161a',
      grid: '#2a2e36',
      wire: '#4da3ff',
      label: '#7dd3fc',
      symbol: '#e5e7eb',
      text: '#e5e7eb',
      pin: '#4da3ff',
      junction: '#4da3ff',
      selection: '#facc15',
      error: '#f87171',
      warning: '#fbbf24',
    },
    board: {
      background: '#101216',
      grid: '#262a32',
      ratsnest: '#78c8ff',
      selection: '#ffd24d',
      text: '#e8e8e8',
      layers: layerSet([
        '#c83434',
        '#3456c8',
        '#34c86e',
        '#c8b434',
        '#f5f5f5',
        '#c8c8c8',
        '#7a2ea0',
        '#5a2e7a',
        '#f2e33c',
        '#8a8a8a',
        '#6a6a6a',
        '#9a9a9a',
        '#7a7a7a',
        '#4da3ff',
        '#ff8a4d',
      ]),
    },
  },
  {
    id: 'dockflow-light',
    label: 'Dockflow Light',
    kind: 'light',
    schematic: {
      background: '#ffffff',
      grid: '#d9dee6',
      wire: '#0057b8',
      label: '#0057b8',
      symbol: '#1a1a1a',
      text: '#1a1a1a',
      pin: '#0057b8',
      junction: '#0057b8',
      selection: '#b45309',
      error: '#b91c1c',
      warning: '#92400e',
    },
    board: {
      background: '#f7f8fa',
      grid: '#d9dee6',
      ratsnest: '#0057b8',
      selection: '#b45309',
      text: '#1a1a1a',
      layers: layerSet([
        '#c83434',
        '#3456c8',
        '#1e8c4e',
        '#8c7a1e',
        '#333333',
        '#555555',
        '#7a2ea0',
        '#5a2e7a',
        '#8c7a1e',
        '#666666',
        '#888888',
        '#555555',
        '#777777',
        '#0057b8',
        '#c2410c',
      ]),
    },
  },
  {
    id: 'kicad-classic',
    label: 'KiCad Classic',
    kind: 'light',
    schematic: {
      background: '#ffffe0',
      grid: '#c8c8a0',
      wire: '#008400',
      label: '#0000c8',
      symbol: '#840000',
      text: '#000000',
      pin: '#840000',
      junction: '#008400',
      selection: '#c800c8',
      error: '#c80000',
      warning: '#c86400',
    },
    board: {
      background: '#000000',
      grid: '#3c3c3c',
      ratsnest: '#c8c8c8',
      selection: '#ffffff',
      text: '#ffffff',
      layers: layerSet([
        '#c80000',
        '#0000c8',
        '#00c800',
        '#c8c800',
        '#ffffff',
        '#c8c8c8',
        '#840084',
        '#5a005a',
        '#c8c800',
        '#848484',
        '#646464',
        '#9a9a9a',
        '#7a7a7a',
        '#00c8c8',
        '#c86400',
      ]),
    },
  },
  {
    id: 'high-contrast-dark',
    label: 'High Contrast Dark',
    kind: 'high-contrast',
    schematic: {
      background: '#000000',
      grid: '#5a5a5a',
      wire: '#00ffff',
      label: '#00ffff',
      symbol: '#ffffff',
      text: '#ffffff',
      pin: '#ffff00',
      junction: '#00ffff',
      selection: '#ffff00',
      error: '#ff5555',
      warning: '#ffaa00',
    },
    board: {
      background: '#000000',
      grid: '#5a5a5a',
      ratsnest: '#ffffff',
      selection: '#ffff00',
      text: '#ffffff',
      layers: layerSet([
        '#ff5555',
        '#5555ff',
        '#55ff55',
        '#ffff55',
        '#ffffff',
        '#dddddd',
        '#ff55ff',
        '#bb55bb',
        '#ffff00',
        '#bbbbbb',
        '#999999',
        '#cccccc',
        '#aaaaaa',
        '#00ffff',
        '#ffaa00',
      ]),
    },
  },
  {
    id: 'high-contrast-light',
    label: 'High Contrast Light',
    kind: 'high-contrast',
    schematic: {
      background: '#ffffff',
      grid: '#767676',
      wire: '#0000cc',
      label: '#0000cc',
      symbol: '#000000',
      text: '#000000',
      pin: '#cc0000',
      junction: '#0000cc',
      selection: '#cc6600',
      error: '#cc0000',
      warning: '#994d00',
    },
    board: {
      background: '#ffffff',
      grid: '#767676',
      ratsnest: '#000000',
      selection: '#cc6600',
      text: '#000000',
      layers: layerSet([
        '#cc0000',
        '#0000cc',
        '#007700',
        '#776600',
        '#000000',
        '#333333',
        '#770077',
        '#550055',
        '#776600',
        '#444444',
        '#666666',
        '#333333',
        '#555555',
        '#006666',
        '#994d00',
      ]),
    },
  },
  {
    id: 'colourblind-safe',
    label: 'Colour-blind Safe (Okabe–Ito)',
    kind: 'colourblind',
    schematic: {
      background: '#101216',
      grid: '#2a2e36',
      wire: '#56b4e9',
      label: '#56b4e9',
      symbol: '#f0e442',
      text: '#ffffff',
      pin: '#e69f00',
      junction: '#56b4e9',
      selection: '#f0e442',
      error: '#d55e00',
      warning: '#e69f00',
    },
    board: {
      background: '#101216',
      grid: '#262a32',
      ratsnest: '#56b4e9',
      selection: '#f0e442',
      text: '#ffffff',
      layers: layerSet([...COLOURBLIND_PALETTE.slice(0, 7), '#ffffff']),
    },
  },
];

export function themeById(id: string): PcbTheme {
  return PCB_THEMES.find((theme) => theme.id === id) ?? PCB_THEMES[0]!;
}

/** Assign palette colours to arbitrary layer names, stable by index. */
export function assignLayerColours(layers: string[], theme: PcbTheme): Record<string, string> {
  const fallback = Object.values(theme.board.layers);
  return Object.fromEntries(
    layers.map((layer, index) => [
      layer,
      theme.board.layers[layer] ?? fallback[index % fallback.length]!,
    ]),
  );
}

export function channelLuminance(value: number): number {
  const srgb = value / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return 0;
  const value = Number.parseInt(match[1]!, 16);
  const r = channelLuminance((value >> 16) & 0xff);
  const g = channelLuminance((value >> 8) & 0xff);
  const b = channelLuminance(value & 0xff);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.2 contrast ratio between two #rrggbb colours (1–21). */
export function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const [lighter, darker] = a >= b ? [a, b] : [b, a];
  return (lighter + 0.05) / (darker + 0.05);
}

export interface ThemeContrastEntry {
  surface: 'schematic' | 'board';
  role: string;
  colour: string;
  background: string;
  ratio: number;
  passesAa: boolean;
}

/** Contrast of every foreground role against its canvas background. */
export function themeContrastReport(theme: PcbTheme): ThemeContrastEntry[] {
  const entries: ThemeContrastEntry[] = [];
  for (const [role, colour] of Object.entries(theme.schematic)) {
    if (role === 'background' || role === 'grid') continue;
    const ratio = contrastRatio(colour, theme.schematic.background);
    entries.push({
      surface: 'schematic',
      role,
      colour,
      background: theme.schematic.background,
      ratio,
      passesAa: ratio >= 4.5,
    });
  }
  for (const role of ['ratsnest', 'selection', 'text'] as const) {
    const colour = theme.board[role];
    const ratio = contrastRatio(colour, theme.board.background);
    entries.push({
      surface: 'board',
      role,
      colour,
      background: theme.board.background,
      ratio,
      passesAa: ratio >= 4.5,
    });
  }
  return entries;
}

/* ------------------------------------------------------------------ */
/* Preferences                                                         */
/* ------------------------------------------------------------------ */

export type MeasurementUnit = 'mm' | 'mil' | 'inch';
export type CursorStyle = 'crosshair' | 'full-crosshair' | 'arrow' | 'dot';
export type WheelAction = 'zoom' | 'pan';
export type GridStyle = 'dots' | 'lines';

export interface PcbPreferences {
  keymapPreset: KeymapPreset;
  schematicTheme: string;
  boardTheme: string;
  /** Grid pitch per editor in mm. */
  gridMm: Record<string, number>;
  snapToGrid: boolean;
  snapToPins: boolean;
  /** Grid rendering: dots or lines (slice 42). */
  gridStyle: GridStyle;
  showGrid: boolean;
  showRulers: boolean;
  cursor: CursorStyle;
  /** Selection highlight width multiplier. */
  selectionWidth: number;
  /** Canvas text font family for schematic/board text. */
  textFont: string;
  /** UI/canvas font scaling, 0.8–1.6. */
  fontScale: number;
  wheelAction: WheelAction;
  pinchZoom: boolean;
  twoFingerPan: boolean;
  touchEnabled: boolean;
  /** Larger hit targets for touch/pen. */
  touchTargetScale: number;
  reducedMotion: 'system' | 'reduce' | 'full';
  announceSelection: boolean;
  announceMarkers: boolean;
  unit: MeasurementUnit;
  decimals: number;
}

export const DEFAULT_PCB_PREFERENCES: PcbPreferences = {
  keymapPreset: 'dockflow',
  schematicTheme: 'dockflow-dark',
  boardTheme: 'dockflow-dark',
  gridMm: { schematic: 1.27, pcb: 0.5, symbol: 1.27, footprint: 0.5 },
  snapToGrid: true,
  snapToPins: true,
  gridStyle: 'dots',
  showGrid: true,
  showRulers: true,
  cursor: 'crosshair',
  selectionWidth: 1,
  textFont: 'sans-serif',
  fontScale: 1,
  wheelAction: 'zoom',
  pinchZoom: true,
  twoFingerPan: true,
  touchEnabled: true,
  touchTargetScale: 1,
  reducedMotion: 'system',
  announceSelection: true,
  announceMarkers: true,
  unit: 'mm',
  decimals: 2,
};

export const clamp = (value: unknown, min: number, max: number, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;

export const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;

/** Repair arbitrary persisted JSON into valid preferences. */
export function normalizePcbPreferences(input: unknown): PcbPreferences {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const gridRaw = (
    typeof raw.gridMm === 'object' && raw.gridMm !== null ? raw.gridMm : {}
  ) as Record<string, unknown>;
  const gridMm: Record<string, number> = {};
  for (const [editor, fallback] of Object.entries(DEFAULT_PCB_PREFERENCES.gridMm)) {
    gridMm[editor] = clamp(gridRaw[editor], 0.01, 25.4, fallback);
  }
  const themeIds = PCB_THEMES.map((theme) => theme.id);
  return {
    keymapPreset: pick(raw.keymapPreset, ['dockflow', 'kicad'], 'dockflow'),
    schematicTheme: pick(raw.schematicTheme, themeIds, 'dockflow-dark'),
    boardTheme: pick(raw.boardTheme, themeIds, 'dockflow-dark'),
    gridMm,
    snapToGrid: typeof raw.snapToGrid === 'boolean' ? raw.snapToGrid : true,
    snapToPins: typeof raw.snapToPins === 'boolean' ? raw.snapToPins : true,
    gridStyle: pick(raw.gridStyle, ['dots', 'lines'], 'dots'),
    showGrid: typeof raw.showGrid === 'boolean' ? raw.showGrid : true,
    showRulers: typeof raw.showRulers === 'boolean' ? raw.showRulers : true,
    cursor: pick(raw.cursor, ['crosshair', 'full-crosshair', 'arrow', 'dot'], 'crosshair'),
    selectionWidth: clamp(raw.selectionWidth, 0.5, 4, 1),
    textFont:
      typeof raw.textFont === 'string' && raw.textFont.length <= 80 && raw.textFont.trim() !== ''
        ? raw.textFont
        : 'sans-serif',
    fontScale: clamp(raw.fontScale, 0.8, 1.6, 1),
    wheelAction: pick(raw.wheelAction, ['zoom', 'pan'], 'zoom'),
    pinchZoom: typeof raw.pinchZoom === 'boolean' ? raw.pinchZoom : true,
    twoFingerPan: typeof raw.twoFingerPan === 'boolean' ? raw.twoFingerPan : true,
    touchEnabled: typeof raw.touchEnabled === 'boolean' ? raw.touchEnabled : true,
    touchTargetScale: clamp(raw.touchTargetScale, 1, 2.5, 1),
    reducedMotion: pick(raw.reducedMotion, ['system', 'reduce', 'full'], 'system'),
    announceSelection: typeof raw.announceSelection === 'boolean' ? raw.announceSelection : true,
    announceMarkers: typeof raw.announceMarkers === 'boolean' ? raw.announceMarkers : true,
    unit: pick(raw.unit, ['mm', 'mil', 'inch'], 'mm'),
    decimals: Math.round(clamp(raw.decimals, 0, 6, 2)),
  };
}

export function snapValue(value: number, gridMm: number, enabled: boolean): number {
  if (!enabled || gridMm <= 0) return value;
  return Math.round(value / gridMm) * gridMm;
}

/* ------------------------------------------------------------------ */
/* Locale measurement formatting                                       */
/* ------------------------------------------------------------------ */

export const UNIT_FACTORS: Record<MeasurementUnit, number> = {
  mm: 1,
  mil: 1000 / 25.4,
  inch: 1 / 25.4,
};

/**
 * Format a millimetre measurement in the chosen unit with the
 * account locale's number formatting (grouping + decimal separator).
 */
export function formatMeasurement(
  mm: number,
  unit: MeasurementUnit,
  locale: string,
  decimals = 2,
): string {
  if (!Number.isFinite(mm)) return '—';
  const value = mm * UNIT_FACTORS[unit];
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
  return `${formatted} ${unit}`;
}

/** Parse "1.27 mm" / "50 mil" / "0,1 inch" / bare mm into millimetres. */
export function parseMeasurement(text: string): number | null {
  const match = /^\s*(-?\d+(?:[.,]\d+)?)\s*(mm|mil|inch|in|")?\s*$/i.exec(text);
  if (!match) return null;
  const value = Number.parseFloat(match[1]!.replace(',', '.'));
  if (!Number.isFinite(value)) return null;
  const unit = (match[2] ?? 'mm').toLowerCase();
  if (unit === 'mil') return value / UNIT_FACTORS.mil;
  if (unit === 'inch' || unit === 'in' || unit === '"') return value / UNIT_FACTORS.inch;
  return value;
}

/* ------------------------------------------------------------------ */
/* Help + omnibar search                                               */
/* ------------------------------------------------------------------ */

export interface PcbHelpTopic {
  id: string;
  title: string;
  body: string;
  url: string;
}
