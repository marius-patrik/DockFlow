import { BUILTIN_GRAPHIC_STYLES } from './appearance';
import { type Appearance, fillItem, type GraphicStyle, solidPaint, strokeItem } from './model';

const libraryStyle = (
  id: string,
  name: string,
  library: string,
  appearance: Appearance,
): GraphicStyle => ({ id, name, library, builtin: true, applyScope: 'replace', appearance });

export interface AppearanceRow {
  type: 'opacity' | 'item' | 'effect';
  id: string;
  label: string;
  visible: boolean;
}

export type AppearanceTargetKind = 'object' | 'group' | 'layer';

export interface AppearanceTarget {
  kind: AppearanceTargetKind;
  id: string;
  label: string;
  appearance: Appearance;
}

export const GRAPHIC_STYLE_LIBRARIES: [
  { name: string; styles: GraphicStyle[] },
  ...{ name: string; styles: GraphicStyle[] }[],
] = [
  { name: 'Basic', styles: BUILTIN_GRAPHIC_STYLES },
  {
    name: 'Buttons',
    styles: [
      libraryStyle('style-button-primary', 'Primary button', 'Buttons', {
        opacity: 1,
        items: [strokeItem(solidPaint('#1864ab'), 1), fillItem(solidPaint('#228be6'))],
      }),
      libraryStyle('style-button-outline', 'Outline button', 'Buttons', {
        opacity: 1,
        items: [strokeItem(solidPaint('#228be6'), 2), fillItem(solidPaint('#ffffff'))],
      }),
      libraryStyle('style-button-danger', 'Danger button', 'Buttons', {
        opacity: 1,
        items: [strokeItem(solidPaint('#c92a2a'), 1), fillItem(solidPaint('#fa5252'))],
      }),
    ],
  },
  {
    name: 'Text effects',
    styles: [
      libraryStyle('style-text-shadow', 'Offset shadow text', 'Text effects', {
        opacity: 1,
        items: [fillItem(solidPaint('#1c1c1e'))],
        effects: [
          {
            id: 'effect-text-shadow',
            kind: 'drop-shadow',
            visible: true,
            opacity: 0.45,
            offsetX: 3,
            offsetY: 3,
            blur: 2,
            color: '#000000',
            blendMode: 'multiply',
          },
        ],
      }),
      libraryStyle('style-text-outline', 'Outlined text', 'Text effects', {
        opacity: 1,
        items: [strokeItem(solidPaint('#1c1c1e'), 2), fillItem(solidPaint('#ffd43b'))],
      }),
    ],
  },
];
