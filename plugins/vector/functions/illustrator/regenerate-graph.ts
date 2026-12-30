import { graphArtwork } from './graph-artwork';
import { mapNodes } from './graphs-map-nodes';
import { type GraphSpec, nodeBounds, type VectorDocument, type VectorNode } from './model';

function findNode(doc: VectorDocument, id: string): VectorNode | null {
  let found: VectorNode | null = null;
  mapNodes(doc.nodes, (node) => {
    if (node.id === id) found = node;
    return node;
  });
  return found;
}

/** Replace a graph's artwork group in place (data edited / dataset applied). */
export function regenerateGraph(doc: VectorDocument, spec: GraphSpec): VectorDocument {
  const existing = findNode(doc, spec.nodeId);
  const bounds = existing ? nodeBounds(existing) : { x: 60, y: 60, width: 420, height: 300 };
  const artwork = graphArtwork(spec, bounds);
  const nodes = existing
    ? mapNodes(doc.nodes, (node) => (node.id === spec.nodeId ? artwork : node))
    : [...doc.nodes, artwork];
  return {
    ...doc,
    nodes,
    graphs: doc.graphs.some((g) => g.id === spec.id)
      ? doc.graphs.map((g) => (g.id === spec.id ? spec : g))
      : [...doc.graphs, spec],
  };
}
