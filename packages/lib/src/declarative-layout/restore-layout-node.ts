import { insertInto } from '@dockflow/lib/declarative-layout/edit-layout-document-insert-into';
import { layoutNodeId } from '@dockflow/lib/declarative-layout/layout-node-id';
import type { LayoutDocument } from '@dockflow/lib/declarative-layout/types';

/** Restore a detached node into a container. */
export function restoreLayoutNode(
  document: LayoutDocument,
  detachedId: string,
  containerId: string,
  index?: number,
): LayoutDocument {
  const detached = document.detached ?? [];
  const at = detached.findIndex((node, i) => layoutNodeId(node, `$.detached[${i}]`) === detachedId);
  const node = detached[at];
  if (!node) throw new Error(`layout edit: no detached node with id "${detachedId}"`);
  const rest = detached.filter((_, i) => i !== at);
  return insertInto(
    { ...document, detached: rest.length ? rest : undefined },
    containerId,
    node,
    index,
  );
}
