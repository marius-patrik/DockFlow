import { fillItem, type GraphicStyle, solidPaint, strokeItem } from './model';

export interface Rgba01 {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type RecolorMode = 'invert' | 'grayscale' | 'saturate' | 'desaturate';

export const BUILTIN_GRAPHIC_STYLES: GraphicStyle[] = [
  {
    id: 'style-outline',
    name: 'Outline',
    builtin: true,
    appearance: { opacity: 1, items: [strokeItem(solidPaint('#1c1c1e'), 2)] },
  },
  {
    id: 'style-sunset',
    name: 'Sunset gradient',
    builtin: true,
    appearance: {
      opacity: 1,
      items: [
        fillItem({
          type: 'gradient',
          gradientType: 'linear',
          angle: 90,
          aspectRatio: 1,
          stops: [
            { offset: 0, color: '#ffd43b', opacity: 1 },
            { offset: 0.55, color: '#f08c00', opacity: 1 },
            { offset: 1, color: '#e64980', opacity: 1 },
          ],
        }),
      ],
    },
  },
  {
    id: 'style-hatch',
    name: 'Hatch',
    builtin: true,
    appearance: {
      opacity: 1,
      items: [
        strokeItem(solidPaint('#1c1c1e'), 1.5),
        fillItem({
          type: 'pattern',
          motif: 'crosshatch',
          foreground: '#1971c2',
          background: '#ffffff',
          scale: 14,
          rotation: 0,
          offsetX: 0,
          offsetY: 0,
        }),
      ],
    },
  },
  {
    id: 'style-double-stroke',
    name: 'Double stroke',
    builtin: true,
    appearance: {
      opacity: 1,
      items: [
        strokeItem(solidPaint('#ffffff'), 2),
        strokeItem(solidPaint('#1c1c1e'), 7),
        fillItem(solidPaint('#4f8ff7')),
      ],
    },
  },
];
