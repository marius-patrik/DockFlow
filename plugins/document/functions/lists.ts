import type { NumberFormat } from './list-format';
import { lvl } from './lists-lvl';

const mk = (id: string, name: string, fn: (i: number) => Partial<ListLevelDef>): MultilevelDef => ({
  id,
  name,
  levels: Array.from({ length: 9 }, (_, i) => lvl(i, fn(i))),
});

export type FollowWith = 'tab' | 'space' | 'nothing';

export interface ListLevelDef {
  format: string; // template with %1..%9
  style: NumberFormat | 'bullet' | 'none';
  bullet: string;
  bulletFont: string;
  bulletSizePt: number;
  bulletColour: string;
  pictureBullet: string | null;
  indentCm: number;
  hangingCm: number;
  follow: FollowWith;
  linkedStyle: string | null;
  restartAfter: number | null;
  legal: boolean;
}

export interface MultilevelDef {
  id: string;
  name: string;
  levels: ListLevelDef[];
}

export interface ListStyle {
  id: string;
  name: string;
  builtin: boolean;
  def: MultilevelDef;
}

export const MULTILEVEL_GALLERY: MultilevelDef[] = [
  mk('legal', 'Legal', (i) => ({
    legal: true,
    format: Array.from({ length: i + 1 }, (_, j) => `%${j + 1}`).join('.') + '.',
  })),
  mk('headings', 'Headings linked', (i) => ({
    linkedStyle: `Heading ${i + 1}`,
    format: Array.from({ length: i + 1 }, (_, j) => `%${j + 1}`).join('.') + '.',
  })),
  mk('outline', 'Outline', (i) => ({
    style:
      (
        [
          'upperRoman',
          'upperAlpha',
          'decimal',
          'lowerAlpha',
          'decimalParen',
          'lowerRoman',
          'lowerAlpha',
          'decimal',
          'lowerAlpha',
        ] as const
      )[i] ?? 'decimal',
    format: `%${i + 1}.`,
  })),
  mk('bullets', 'Bullets', (i) => ({
    style: 'bullet',
    bullet: ['•', '○', '▪'][i % 3] ?? '•',
    format: '',
  })),
  mk('decimal', 'Decimal multilevel', (i) => ({
    format: Array.from({ length: i + 1 }, (_, j) => `%${j + 1}`).join('.') + '.',
  })),
];

export interface NumberingState {
  mode: 'new' | 'continue' | 'set';
  value: number;
  resumed: boolean;
}

export interface ListItem {
  text: string;
  level: number;
}

export const BUILTIN_LIST_STYLES: ListStyle[] = MULTILEVEL_GALLERY.map((def) => ({
  id: def.id,
  name: def.name,
  builtin: true,
  def,
}));

export const NUMFMT: Record<string, string> = {
  decimal: 'decimal',
  decimalParen: 'decimal',
  lowerAlpha: 'lowerLetter',
  upperAlpha: 'upperLetter',
  lowerRoman: 'lowerRoman',
  upperRoman: 'upperRoman',
  padded: 'decimalZero',
  bullet: 'bullet',
  none: 'none',
};

export { levelMarker } from './level-marker';
export {
  type CaptionNumberStyle,
  type NumberedBlockResult,
  numberDocumentBlocks,
} from './number-document-blocks';
