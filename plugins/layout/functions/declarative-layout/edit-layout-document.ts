import type { LayoutNode } from './types';

export interface Located {
  node: LayoutNode;
  path: string;
  parent: LayoutNode | null;
  index: number;
}
