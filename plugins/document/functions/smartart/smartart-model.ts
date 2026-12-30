import { colour } from './colour';
import { layout } from './layout';

export const SMARTART_CATEGORIES = [
  'list',
  'process',
  'cycle',
  'hierarchy',
  'relationship',
  'matrix',
  'pyramid',
  'picture',
] as const;

export type SmartArtCategory = (typeof SMARTART_CATEGORIES)[number];

export interface SmartArtLayout {
  id: string;
  category: SmartArtCategory;
}

export const SMARTART_LAYOUTS: SmartArtLayout[] = [
  layout('vertical-list', 'list'),
  layout('horizontal-list', 'list'),
  layout('trapezoid-list', 'list'),
  layout('basic-process', 'process'),
  layout('chevron-process', 'process'),
  layout('step-up-process', 'process'),
  layout('basic-cycle', 'cycle'),
  layout('radial-cycle', 'cycle'),
  layout('block-cycle', 'cycle'),
  layout('org-chart', 'hierarchy'),
  layout('horizontal-hierarchy', 'hierarchy'),
  layout('table-hierarchy', 'hierarchy'),
  layout('radial-relationship', 'relationship'),
  layout('converging', 'relationship'),
  layout('diverging', 'relationship'),
  layout('basic-matrix', 'matrix'),
  layout('titled-matrix', 'matrix'),
  layout('grid-matrix', 'matrix'),
  layout('basic-pyramid', 'pyramid'),
  layout('inverted-pyramid', 'pyramid'),
  layout('segmented-pyramid', 'pyramid'),
  layout('picture-list', 'picture'),
  layout('picture-process', 'picture'),
  layout('picture-cycle', 'picture'),
];

export interface SmartArtColour {
  fill: string;
  outline: string;
  text: string;
}

export interface SmartArtColourScheme {
  id: string;
  colours: SmartArtColour[];
}

export const SMARTART_COLOUR_SCHEMES: SmartArtColourScheme[] = [
  {
    id: 'colourful',
    colours: [
      colour('#4472c4', '#2f5597'),
      colour('#ed7d31', '#c55a11'),
      colour('#a5a5a5', '#7f7f7f'),
      colour('#ffc000', '#bf9000', '#262626'),
      colour('#5b9bd5', '#2e75b6'),
      colour('#70ad47', '#548235'),
      colour('#7030a0', '#402060'),
      colour('#e36c9a', '#b83a6e'),
    ],
  },
  {
    id: 'monochromatic',
    colours: [
      colour('#2f5597', '#1f3864'),
      colour('#4472c4', '#2f5597'),
      colour('#5b9bd5', '#2e75b6'),
      colour('#8eaadb', '#5b9bd5', '#1f3864'),
      colour('#b4c6e7', '#8eaadb', '#1f3864'),
      colour('#d6e0f0', '#b4c6e7', '#1f3864'),
    ],
  },
  {
    id: 'blue',
    colours: [
      colour('#2e75b6', '#1f4e79'),
      colour('#5b9bd5', '#2e75b6'),
      colour('#9dc3e6', '#5b9bd5', '#1f4e79'),
    ],
  },
  {
    id: 'green',
    colours: [
      colour('#548235', '#375623'),
      colour('#70ad47', '#548235'),
      colour('#a9d08e', '#70ad47', '#375623'),
    ],
  },
  {
    id: 'warm',
    colours: [
      colour('#c55a11', '#833c00'),
      colour('#ed7d31', '#c55a11'),
      colour('#f4b183', '#ed7d31', '#833c00'),
    ],
  },
  {
    id: 'greyscale',
    colours: [
      colour('#404040', '#262626'),
      colour('#737373', '#595959'),
      colour('#bfbfbf', '#a6a6a6', '#262626'),
      colour('#d9d9d9', '#bfbfbf', '#262626'),
    ],
  },
];

export const SMARTART_STYLES = ['simple', 'polished', 'intense', 'outline'] as const;

export type SmartArtStyle = (typeof SMARTART_STYLES)[number];

export interface SmartArtItem {
  id: string;
  text: string;
  level: number;
  iconId: string;
}

export interface DocumentSmartArt {
  layoutId: string;
  items: SmartArtItem[];
  widthCm: number;
  heightCm: number;
  colourSchemeId: string;
  styleId: SmartArtStyle;
  altText: string;
}

export const SAMPLE_ICONS = ['check', 'star', 'heart', 'zap', 'shield', 'globe', 'bell', 'book'];

export type SmartArtNodeShape = 'rounded' | 'rect' | 'chevron' | 'circle' | 'trapezoid' | 'segment';

export interface SmartArtNode {
  itemIndex: number;
  x: number;
  y: number;
  w: number;
  h: number;
  shape: SmartArtNodeShape;
  /** Polygon points for trapezoid/segment shapes. */
  points?: [number, number][];
  icon: boolean;
}

export interface SmartArtConnector {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  arrow: boolean;
}

export interface SmartArtGeometry {
  width: number;
  height: number;
  nodes: SmartArtNode[];
  connectors: SmartArtConnector[];
}

export const W = 1000;

export const PAD = 36;
