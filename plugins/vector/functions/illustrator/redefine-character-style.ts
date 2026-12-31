import type { VectorDocument } from './model';

/** Redefine a character style from a node's direct attrs (clears overrides). */
export function redefineCharacterStyle(
  doc: VectorDocument,
  styleId: string,
  fromNodeId: string,
): VectorDocument {
  const node = doc.nodes.find((n) => n.id === fromNodeId && n.kind === 'text');
  if (node?.kind !== 'text') return doc;
  return {
    ...doc,
    characterStyles: doc.characterStyles.map((s) =>
      s.id === styleId ? { ...s, attrs: { ...s.attrs, ...node.character } } : s,
    ),
    nodes: doc.nodes.map((n) =>
      n.id === fromNodeId && n.kind === 'text'
        ? { ...n, character: undefined, glyphSubpaths: undefined }
        : n,
    ),
  };
}
