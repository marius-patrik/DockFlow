import { findNode } from './automation-find-node';
import { type DataSet, newId, type VectorDocument } from './model';

/** Capture current artwork state as a data set (§19). */
export function captureDataSet(doc: VectorDocument, name: string): DataSet {
  const values: DataSet['values'] = {};
  for (const variable of doc.variables) {
    const node = variable.nodeId ? findNode(doc, variable.nodeId) : null;
    if (variable.kind === 'visibility') values[variable.id] = node?.visible ?? true;
    else if (variable.kind === 'text') values[variable.id] = node?.kind === 'text' ? node.text : '';
    else if (variable.kind === 'linked-file')
      values[variable.id] = node?.kind === 'image' ? (node.linkPath ?? node.src ?? '') : '';
    else {
      const graph = doc.graphs.find((g) => g.nodeId === variable.nodeId);
      values[variable.id] = graph ? JSON.stringify(graph.data) : '[]';
    }
  }
  return { id: newId('dataset'), name, values };
}
