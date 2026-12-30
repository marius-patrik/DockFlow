import { containerGroup } from './containers-container-group';
import { insertAt } from './containers-insert-at';
import { takeSelection } from './containers-take-selection';
import { type EnvelopeSpec, nodeSubpaths, type VectorDocument } from './model';

/** Object > Envelope Distort > Make with Warp/Mesh/Top Object. */
export function makeEnvelope(
  doc: VectorDocument,
  ids: string[],
  spec: EnvelopeSpec,
): VectorDocument {
  const { selected, rest, index } = takeSelection(doc, ids);
  if (selected.length === 0) return doc;
  let contents = selected;
  let envelope = spec;
  if (spec.mode === 'top-object') {
    if (selected.length < 2) return doc;
    const top = selected[selected.length - 1];
    if (!top) return doc;
    contents = selected.slice(0, -1);
    envelope = { ...spec, topSubpaths: nodeSubpaths(top) };
  }
  return {
    ...doc,
    nodes: insertAt(rest, index, containerGroup('Envelope', contents, { envelope })),
  };
}
