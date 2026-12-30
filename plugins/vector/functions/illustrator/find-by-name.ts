import type { Rect } from './artboard-view';
import { boundsOf } from './bounds-of';
import type { Vec, VectorDocument } from './model';
import { flattenNodes } from './selection-flatten-nodes';

/** Find object by name (Layers search): matches + centre to zoom to. */
export function findByName(
  doc: VectorDocument,
  query: string,
): { nodeIds: string[]; centre: Vec | null; bounds: Rect | null } {
  const needle = query.trim().toLowerCase();
  if (!needle) return { nodeIds: [], centre: null, bounds: null };
  const matches = flattenNodes(doc)
    .filter((f) => f.node.name.toLowerCase().includes(needle))
    .map((f) => f.node);
  const bounds = boundsOf(matches, doc.viewPrefs.usePreviewBounds ? 'preview' : 'geometric');
  return {
    nodeIds: matches.map((n) => n.id),
    bounds,
    centre: bounds ? { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 } : null,
  };
}
