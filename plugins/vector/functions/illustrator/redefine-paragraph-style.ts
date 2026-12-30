import type { VectorDocument } from './model';

export function redefineParagraphStyle(
  doc: VectorDocument,
  styleId: string,
  fromNodeId: string,
): VectorDocument {
  const node = doc.nodes.find((n) => n.id === fromNodeId && n.kind === 'text');
  if (node?.kind !== 'text') return doc;
  return {
    ...doc,
    paragraphStyles: doc.paragraphStyles.map((s) =>
      s.id === styleId
        ? {
            ...s,
            attrs: { ...s.attrs, ...node.paragraph },
            character: { ...s.character, ...node.character },
          }
        : s,
    ),
    nodes: doc.nodes.map((n) =>
      n.id === fromNodeId && n.kind === 'text'
        ? { ...n, paragraph: undefined, character: undefined, glyphSubpaths: undefined }
        : n,
    ),
  };
}
