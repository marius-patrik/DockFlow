import { normalizeDocument, type VectorDocument, type VectorNode } from './model';

/** Find Font: replace a family document-wide (text + character styles). */
export function replaceFont(
  doc: VectorDocument,
  from: string,
  to: string,
): { document: VectorDocument; replaced: number } {
  let replaced = 0;
  const mapNodes = (nodes: VectorNode[]): VectorNode[] =>
    nodes.map((node) => {
      if (node.kind === 'group') return { ...node, children: mapNodes(node.children) };
      if (node.kind === 'text' && (node.character?.fontFamily ?? 'Noto Sans') === from) {
        replaced += 1;
        return { ...node, character: { ...node.character, fontFamily: to } };
      }
      return node;
    });
  const next: VectorDocument = {
    ...doc,
    nodes: mapNodes(doc.nodes),
    characterStyles: doc.characterStyles.map((style) =>
      style.attrs.fontFamily === from
        ? { ...style, attrs: { ...style.attrs, fontFamily: to } }
        : style,
    ),
  };
  return { document: normalizeDocument(next), replaced };
}
