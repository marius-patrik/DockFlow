import { boundsOf } from './bounds-of';
import type { VectorDocument } from './model';
import { nodesOnArtboard } from './nodes-on-artboard';
import { updateArtboard } from './update-artboard';

export function fitArtboardToArtwork(
  doc: VectorDocument,
  id: string,
  selectionIds?: string[],
): VectorDocument {
  const nodes = selectionIds?.length
    ? doc.nodes.filter((n) => selectionIds.includes(n.id))
    : nodesOnArtboard(
        doc,
        doc.artboards.find((b) => b.id === id) ??
          doc.artboards[0] ?? { id, name: 'Artboard 1', x: 0, y: 0, width: 800, height: 600 },
      );
  const bounds = boundsOf(nodes);
  if (!bounds) return doc;
  return updateArtboard(doc, id, bounds);
}
