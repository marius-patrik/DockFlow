import type { VectorNode } from './model';

export type AlignMode = 'left' | 'centre-x' | 'right' | 'top' | 'centre-y' | 'bottom';

export type AlignTarget = 'selection' | 'key-object' | 'artboard';

export type AlignBounds = 'geometric' | 'preview' | 'glyph';

export type DistributeAxis = 'horizontal' | 'vertical';

export type DistributeBy = 'centres' | 'edges';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AlignOptions {
  target?: AlignTarget | undefined;
  keyNodeId?: string | undefined;
  artboardId?: string | undefined;
  bounds?: AlignBounds | undefined;
  pixelGrid?: boolean | undefined;
}

export interface DistributeOptions extends AlignOptions {
  by?: DistributeBy | undefined;
  /** Fixed gap between facing edges; overrides even distribution. */
  spacing?: number | undefined;
}

export interface Entry {
  node: VectorNode;
  rect: Rect;
}
