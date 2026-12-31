import { containerGroup } from './containers-container-group';
import { insertAt } from './containers-insert-at';
import { takeSelection } from './containers-take-selection';
import type { RepeatSpec, VectorDocument } from './model';

/** Object > Repeat > Radial/Grid/Mirror. */
export function makeRepeat(doc: VectorDocument, ids: string[], spec: RepeatSpec): VectorDocument {
  const { selected, rest, index } = takeSelection(doc, ids);
  if (selected.length === 0) return doc;
  const name =
    spec.mode === 'radial'
      ? 'Radial Repeat'
      : spec.mode === 'grid'
        ? 'Grid Repeat'
        : 'Mirror Repeat';
  return {
    ...doc,
    nodes: insertAt(rest, index, containerGroup(name, selected, { repeat: spec })),
  };
}
