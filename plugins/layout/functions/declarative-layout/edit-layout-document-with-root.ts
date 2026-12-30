import type { LayoutDocument, LayoutNode } from '@dockflow/lib/declarative-layout/types';

export function withRoot(document: LayoutDocument, root: LayoutNode): LayoutDocument {
  return { ...document, root };
}
