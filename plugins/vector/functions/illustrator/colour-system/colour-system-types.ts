import type { Swatch, SwatchColorMode } from '../model';
import { lib } from './lib';

// --- Colour definition ----------------------------------------------------
export const COLOR_MODES: SwatchColorMode[] = ['cmyk', 'rgb', 'hsb', 'web', 'lab', 'grayscale'];

export interface SwatchOptionsPatch {
  name?: string | undefined;
  kind?: Swatch['kind'] | undefined;
  global?: boolean | undefined;
  colorMode?: SwatchColorMode | undefined;
  values?: number[] | undefined;
  alternate?: { mode: 'lab' | 'cmyk'; values: number[] } | undefined;
  tint?: number | undefined;
}

// --- Libraries ---------------------------------------------------------------
export interface SwatchLibrary {
  id: string;
  name: string;
  swatches: { name: string; color: string; kind?: 'process' | 'spot' }[];
}

/** Built-in libraries as data. Licensed books (Pantone/HKS/DIC/Toyo/
 * Trumatch/Focoltone/ANPA) are a licensing decision — not shipped. */
export const SWATCH_LIBRARIES: [SwatchLibrary, ...SwatchLibrary[]] = [
  lib('nature', 'Nature', [
    ['Forest', '#1b4332'],
    ['Moss', '#52796f'],
    ['Sage', '#95a58a'],
    ['Fern', '#40916c'],
    ['Sky', '#74c0fc'],
    ['Ocean', '#1864ab'],
    ['Sand', '#e6ccb2'],
    ['Clay', '#b08968'],
    ['Bark', '#5f4636'],
    ['Stone', '#868e96'],
  ]),
  lib('food', 'Food', [
    ['Tomato', '#e03131'],
    ['Carrot', '#fd7e14'],
    ['Lemon', '#ffd43b'],
    ['Avocado', '#66a80f'],
    ['Berry', '#862e9c'],
    ['Chocolate', '#5f3dc4'],
    ['Cream', '#fff4e6'],
    ['Coffee', '#4b2e2b'],
    ['Mint', '#63e6be'],
    ['Peach', '#ffa8a8'],
  ]),
  lib('web', 'Web', [
    ['Web Red', '#ff0000'],
    ['Web Green', '#00ff00'],
    ['Web Blue', '#0000ff'],
    ['Web Cyan', '#00ffff'],
    ['Web Magenta', '#ff00ff'],
    ['Web Yellow', '#ffff00'],
    ['Web Grey', '#808080'],
    ['Web Silver', '#c0c0c0'],
    ['Web Navy', '#000080'],
    ['Web Teal', '#008080'],
  ]),
  lib('earth', 'Earth tones', [
    ['Terracotta', '#c1666b'],
    ['Ochre', '#d4a017'],
    ['Umber', '#635147'],
    ['Sienna', '#a0522d'],
    ['Olive', '#808000'],
    ['Khaki', '#bdb76b'],
    ['Rust', '#b7410e'],
    ['Slate', '#4a5568'],
  ]),
  lib('skin', 'Skin tones', [
    ['Skin 1', '#ffe0bd'],
    ['Skin 2', '#f1c27d'],
    ['Skin 3', '#e0ac69'],
    ['Skin 4', '#c68642'],
    ['Skin 5', '#8d5524'],
    ['Skin 6', '#5c3a21'],
  ]),
  lib('pastels', 'Pastels', [
    ['Pastel Pink', '#ffd6e0'],
    ['Pastel Peach', '#ffe5d4'],
    ['Pastel Yellow', '#fff3b0'],
    ['Pastel Mint', '#d8f3dc'],
    ['Pastel Blue', '#caf0f8'],
    ['Pastel Lilac', '#e0c3fc'],
  ]),
  lib(
    'neons',
    'Neons',
    [
      ['Neon Pink', '#ff2e88'],
      ['Neon Orange', '#ff6d00'],
      ['Neon Yellow', '#eaff00'],
      ['Neon Green', '#39ff14'],
      ['Neon Cyan', '#00e5ff'],
      ['Neon Violet', '#7c4dff'],
    ],
    'spot',
  ),
  lib(
    'metallics',
    'Metallics',
    [
      ['Gold', '#c9a227'],
      ['Silver', '#c0c0c0'],
      ['Bronze', '#a97142'],
      ['Copper', '#b87333'],
      ['Pewter', '#8a9199'],
      ['Rose Gold', '#b76e79'],
    ],
    'spot',
  ),
  lib('cmyk-book', 'CMYK process book', [
    ['CMYK 100C', '#00a3e0'],
    ['CMYK 100M', '#e6007e'],
    ['CMYK 100Y', '#ffed00'],
    ['CMYK 100K', '#000000'],
    ['CMYK Rich Black', '#1a1a2e'],
    ['CMYK Warm Grey', '#8a817c'],
    ['CMYK Cool Grey', '#7d8590'],
    ['CMYK Reflex Blue', '#001489'],
  ]),
];

// --- Colour Guide ---------------------------------------------------------------
export type VariationKind = 'tints-shades' | 'warm-cool' | 'vivid-muted';

// --- Recolor Artwork --------------------------------------------------------------
export interface RecolorAssignOptions {
  preserveTints?: boolean | undefined;
  preserveSpotGlobal?: boolean | undefined;
}
