import { mapNodes } from './automation-map-nodes';
import type { DataSet, VectorDocument } from './model';
import { regenerateGraph } from './regenerate-graph';

/** Apply a data set to the artwork: visibility/text/image/graph swaps. */
export function applyDataSet(doc: VectorDocument, dataSet: DataSet): VectorDocument {
  let next: VectorDocument = { ...doc, nodes: doc.nodes, graphs: [...doc.graphs] };
  for (const variable of doc.variables) {
    const value = dataSet.values[variable.id];
    if (value === undefined || !variable.nodeId) continue;
    if (variable.kind === 'graph-data') {
      try {
        const data = JSON.parse(String(value)) as number[][];
        next = {
          ...next,
          graphs: next.graphs.map((g) => (g.nodeId === variable.nodeId ? { ...g, data } : g)),
        };
        const graph = next.graphs.find((g) => g.nodeId === variable.nodeId);
        if (graph) next = regenerateGraph(next, graph);
      } catch {
        // Invalid graph payload leaves the graph untouched.
      }
      continue;
    }
    next = {
      ...next,
      nodes: mapNodes(next.nodes, (node) => {
        if (node.id !== variable.nodeId) return node;
        if (variable.kind === 'visibility') return { ...node, visible: value === true };
        if (variable.kind === 'text' && node.kind === 'text')
          return { ...node, text: String(value), glyphSubpaths: undefined };
        if (variable.kind === 'linked-file' && node.kind === 'image') {
          const source = String(value);
          return source.startsWith('data:')
            ? { ...node, src: source, embedded: true, linkStatus: 'ok' as const }
            : { ...node, linkPath: source, embedded: false, linkStatus: 'ok' as const };
        }
        return node;
      }),
    };
  }
  return next;
}
