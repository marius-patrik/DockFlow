import { LAYER_COLOURS } from './board';

const inner = (hexes: string[]) =>
  Object.fromEntries(hexes.map((hex, index) => [`In${index + 1}.Cu`, hex]));

export interface BoardTheme {
  id: string;
  name: string;
  colours: Record<string, string>;
}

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

export const HEX = /^#[0-9a-f]{6}$/i;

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

export interface LayerDisplay {
  visible: boolean;
  opacity: number;
  colour: string;
}

export interface MagneticSnap {
  point: [number, number];
  kind: 'pad' | 'track-end' | 'graphic' | 'origin' | 'grid';
  label: string;
  distanceMm: number;
}
