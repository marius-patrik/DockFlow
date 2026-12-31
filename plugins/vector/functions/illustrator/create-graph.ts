import { type GraphSpec, type GraphType, newId, type VectorDocument } from './model';
import { regenerateGraph } from './regenerate-graph';

export function createGraph(
  doc: VectorDocument,
  type: GraphType,
  data: number[][],
  categories: string[],
  seriesNames: string[],
): { document: VectorDocument; graph: GraphSpec } {
  const spec: GraphSpec = {
    id: newId('graph'),
    nodeId: newId('graph-node'),
    type,
    data,
    categories,
    seriesNames,
    legend: 'right',
    valueAxisTitle: '',
    categoryAxisTitle: '',
    design: 'flat',
  };
  return { document: regenerateGraph(doc, spec), graph: spec };
}
