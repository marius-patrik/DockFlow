import { containerGroup } from './containers-container-group';
import { insertAt } from './containers-insert-at';
import { takeSelection } from './containers-take-selection';
import type { BlendSpec, VectorDocument } from './model';

/** Object > Blend > Make: first two selected objects are the sources. */
export function makeBlend(doc: VectorDocument, ids: string[], spec: BlendSpec): VectorDocument {
  const { selected, rest, index } = takeSelection(doc, ids);
  if (selected.length < 2) return doc;
  return {
    ...doc,
    nodes: insertAt(rest, index, containerGroup('Blend', selected.slice(0, 2), { blend: spec })),
  };
}
