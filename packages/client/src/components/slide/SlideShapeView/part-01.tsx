import type { CSSProperties } from 'react';
import type { SlideShape } from '@/lib/slide-model';

export const CLIP_PATHS: Record<string, string> = {
  triangle: 'polygon(50% 0%, 100% 100%, 0% 100%)',
  diamond: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
  arrow: 'polygon(0% 25%, 65% 25%, 65% 0%, 100% 50%, 65% 100%, 65% 75%, 0% 75%)',
  star: 'polygon(50% 0%, 62% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 38% 35%)',
};

export const ICON_ELEMENTS = new Set(['path', 'circle', 'ellipse', 'rect']);

export const ICON_ATTRIBUTES = new Set([
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'width',
  'height',
]);

export interface SlideShapeViewProps {
  shape: SlideShape;
  deckWidthIn: number;
  deckHeightIn: number;
  /** Multiply point sizes by this to get CSS px at current canvas scale. */
  fontScale: number;
  accent: string;
  selected?: boolean | undefined;
  editing?: boolean | undefined;
  interactive?: boolean | undefined;
  style?: CSSProperties | undefined;
  onPointerDown?:
    | ((e: React.PointerEvent, shape: SlideShape, mode: 'move' | 'resize' | 'rotate') => void)
    | undefined;
  onDoubleClick?: ((shape: SlideShape) => void) | undefined;
  onTextChange?: ((shape: SlideShape, text: string) => void) | undefined;
  onShapePatch?: ((shape: SlideShape, patch: Partial<SlideShape>) => void) | undefined;
  onEditEnd?: (() => void) | undefined;
  highlightQuery?: string | undefined;
  spellcheck?: boolean | undefined;
  /** Follow hyperlink/action/zoom (present click, editor Ctrl+click, hover action). */
  onFollowLink?: ((shape: SlideShape) => void) | undefined;
}
