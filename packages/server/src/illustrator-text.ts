import type { Subpath } from '@dockflow/plugin-vector/functions/illustrator/model';

export interface FontFamily {
  family: string;
  styles: { style: string; path: string }[];
}

export const FONT_DIRS: [string, string[]][] = [
  [
    'Noto Sans',
    [
      'noto/NotoSans-Regular.ttf',
      'noto/NotoSans-Bold.ttf',
      'noto/NotoSans-Italic.ttf',
      'noto/NotoSans-BoldItalic.ttf',
    ],
  ],
  [
    'Noto Serif',
    ['noto/NotoSerif-Regular.ttf', 'noto/NotoSerif-Bold.ttf', 'noto/NotoSerif-Italic.ttf'],
  ],
  ['DejaVu Sans', ['dejavu/DejaVuSans.ttf', 'dejavu/DejaVuSans-Bold.ttf']],
  ['DejaVu Serif', ['dejavu/DejaVuSerif.ttf', 'dejavu/DejaVuSerif-Bold.ttf']],
  ['DejaVu Sans Mono', ['dejavu/DejaVuSansMono.ttf', 'dejavu/DejaVuSansMono-Bold.ttf']],
  [
    'Liberation Sans',
    [
      'liberation/LiberationSans-Regular.ttf',
      'liberation/LiberationSans-Bold.ttf',
      'liberation/LiberationSans-Italic.ttf',
    ],
  ],
  [
    'Liberation Serif',
    ['liberation/LiberationSerif-Regular.ttf', 'liberation/LiberationSerif-Bold.ttf'],
  ],
  [
    'Liberation Mono',
    ['liberation/LiberationMono-Regular.ttf', 'liberation/LiberationMono-Bold.ttf'],
  ],
  ['FreeSans', ['freefont/FreeSans.ttf', 'freefont/FreeSansBold.ttf']],
  ['FreeSerif', ['freefont/FreeSerif.ttf', 'freefont/FreeSerifBold.ttf']],
];

export type Hb = typeof import('harfbuzzjs');

export interface LoadedFont {
  hb: Hb;
  face: InstanceType<Hb['Face']>;
  font: InstanceType<Hb['Font']>;
  upem: number;
}

export interface TextLayout {
  glyphSubpaths: Subpath[];
  lines: { text: string; width: number }[];
  overflowText: string;
  width: number; // points
  height: number; // points
}
