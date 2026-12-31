import { insertInto } from '@dockflow/lib/declarative-layout/edit-layout-document-insert-into';
import type { LayoutDocument, LayoutNode } from '@dockflow/lib/declarative-layout/types';

let instanceCounter = 0;

/** Add an element (chrome or `panel:<id>`) into a container. */
export function addLayoutElement(
  document: LayoutDocument,
  containerId: string,
  elementId: string,
  index?: number,
): LayoutDocument {
  instanceCounter += 1;
  const child: LayoutNode = {
    element: elementId,
    id: `${elementId}-${instanceCounter}`,
  };
  return insertInto(document, containerId, child, index);
}
