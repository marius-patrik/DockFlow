export const ARRANGE_WRAPS = [
  'inline',
  'square',
  'tight',
  'through',
  'top-bottom',
  'behind',
  'front',
] as const;

export type ArrangeWrap = (typeof ARRANGE_WRAPS)[number];

export const WRAP_SIDES = ['both', 'left', 'right', 'largest'] as const;

export type WrapSide = (typeof WRAP_SIDES)[number];

export const H_RELATIVE_TO = ['margin', 'page', 'column', 'character'] as const;

export type HorizontalRelativeTo = (typeof H_RELATIVE_TO)[number];

export const V_RELATIVE_TO = ['margin', 'page', 'paragraph', 'line'] as const;

export type VerticalRelativeTo = (typeof V_RELATIVE_TO)[number];

export const H_ALIGNS = ['left', 'centre', 'right', 'inside', 'outside'] as const;

export type HorizontalAlign = (typeof H_ALIGNS)[number];

export const V_ALIGNS = ['top', 'centre', 'bottom', 'inside', 'outside'] as const;

export type VerticalAlign = (typeof V_ALIGNS)[number];

export const ARRANGE_OBJECT_KINDS = [
  'picture',
  'shape',
  'drawing',
  'chart',
  'smartart',
  'table',
  'textbox',
] as const;

export type ArrangeObjectKind = (typeof ARRANGE_OBJECT_KINDS)[number];

/** Node type name -> arrange object kind (shared inventory contract). */
export const ARRANGE_NODE_KINDS: Record<string, ArrangeObjectKind> = {
  image: 'picture',
  documentShape: 'shape',
  documentDrawing: 'drawing',
  documentChart: 'chart',
  documentSmartArt: 'smartart',
  table: 'table',
};

export interface WrapPoint {
  /** 0..100 across the object box. */
  x: number;
  y: number;
}

export interface RelativeSize {
  percent: number;
  relativeTo: 'page' | 'margin';
}

export interface ObjectArrange {
  name: string;
  wrap: ArrangeWrap;
  wrapSide: WrapSide;
  /** Tight/through contour; empty = box contour. */
  wrapPoints: WrapPoint[];
  distanceCm: { top: number; bottom: number; left: number; right: number };
  horizontal: { relativeTo: HorizontalRelativeTo; align: HorizontalAlign; offsetCm: number };
  vertical: { relativeTo: VerticalRelativeTo; align: VerticalAlign; offsetCm: number };
  zOrder: number;
  hidden: boolean;
  groupId: string | null;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  widthCm: number | null;
  heightCm: number | null;
  lockAspect: boolean;
  relativeWidth: RelativeSize | null;
  relativeHeight: RelativeSize | null;
  moveWithText: boolean;
  lockAnchor: boolean;
  /** Document-order index of the anchor paragraph; -1 = unrecorded. */
  anchorParagraph: number;
}

export interface PositionPreset {
  id: string;
  horizontal: HorizontalAlign;
  vertical: VerticalAlign;
  wrap: ArrangeWrap;
}

/** Word's 9-point Position gallery (with text wrapping, square). */
export const POSITION_PRESETS: PositionPreset[] = (
  [
    ['top-left', 'left', 'top'],
    ['top-centre', 'centre', 'top'],
    ['top-right', 'right', 'top'],
    ['middle-left', 'left', 'centre'],
    ['middle-centre', 'centre', 'centre'],
    ['middle-right', 'right', 'centre'],
    ['bottom-left', 'left', 'bottom'],
    ['bottom-centre', 'centre', 'bottom'],
    ['bottom-right', 'right', 'bottom'],
  ] as Array<[string, HorizontalAlign, VerticalAlign]>
).map(([id, horizontal, vertical]) => ({ id, horizontal, vertical, wrap: 'square' as const }));

export interface DocumentObject {
  /** Stable within one inventory pass: document-order index. */
  index: number;
  kind: ArrangeObjectKind;
  name: string;
  arrange: ObjectArrange;
}

export interface JsonNode {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: JsonNode[];
  text?: string;
}

export type ZOrderMove = 'forward' | 'front' | 'backward' | 'back';

export interface ObjectRect {
  index: number;
  xCm: number;
  yCm: number;
  widthCm: number;
  heightCm: number;
}

export type AlignMode = 'left' | 'centre' | 'right' | 'top' | 'middle' | 'bottom';

export type AlignTarget = 'selected' | 'page' | 'margin';
export { alignRects } from './align-rects';
export { applyPositionPreset } from './apply-position-preset';
export { arrangeCssStyle } from './arrange-css-style';
export { collectDocumentObjects } from './collect-document-objects';
export { distributeRects } from './distribute-rects';
export { flipArrange } from './flip-arrange';
export { groupObjects } from './group-objects';
export { isDefaultArrange } from './is-default-arrange';
export { moveZOrder } from './move-z-order';
export { normalizeObjectArrange } from './normalize-object-arrange';
export { rotateArrange } from './rotate-arrange';
