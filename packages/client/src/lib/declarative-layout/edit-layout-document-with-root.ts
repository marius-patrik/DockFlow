import type { LayoutDocument, LayoutNode } from './types';

export function withRoot(document: LayoutDocument, root: LayoutNode): LayoutDocument {
  return { ...document, root };
}
