import { layerSet } from './layer-set';
import type { KeymapPreset } from './pcb-commands';
import type { PcbEditorId } from './pcb-editors';

export interface KeymapConflict {
  binding: string;
  editor: PcbEditorId;
  commandIds: string[];
}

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

export interface ThemeContrastEntry {
  surface: 'schematic' | 'board';
  role: string;
  colour: string;
  background: string;
  ratio: number;
  passesAa: boolean;
}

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

export const UNIT_FACTORS: Record<MeasurementUnit, number> = {
  mm: 1,
  mil: 1000 / 25.4,
  inch: 1 / 25.4,
};

export interface PcbHelpTopic {
  id: string;
  title: string;
  body: string;
  url: string;
}
