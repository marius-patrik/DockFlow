import type { VectorDocument } from './model';

export function replaceFont(doc: VectorDocument, from: string, to: string): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((n) =>
      n.kind === 'text' && (n.character?.fontFamily ?? 'Noto Sans') === from
        ? { ...n, character: { ...n.character, fontFamily: to }, glyphSubpaths: undefined }
        : n,
    ),
  };
}
