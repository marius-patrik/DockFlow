import type { TiptapNode } from '@dockflow/client/lib/document-types';

/** Document root for the current synchronous serialize pass (§7). */
let root: TiptapNode | null = null;

export function getActiveDocument(): TiptapNode | null {
  return root;
}

export function setActiveDocument(next: TiptapNode | null): void {
  root = next;
}
