import type { VectorDocument } from './model';
import { flattenNodes } from './selection-flatten-nodes';

/** Apply a saved selection: ids that still exist and are selectable. */
export function applySavedSelection(doc: VectorDocument, id: string): string[] {
  const saved = doc.savedSelections.find((s) => s.id === id);
  if (!saved) return [];
  const selectable = new Set(
    flattenNodes(doc)
      .filter((f) => f.selectable)
      .map((f) => f.node.id),
  );
  return saved.nodeIds.filter((nodeId) => selectable.has(nodeId));
}
