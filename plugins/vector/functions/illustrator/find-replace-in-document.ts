import type { VectorDocument } from './model';

export function findReplaceInDocument(
  doc: VectorDocument,
  find: string,
  replace: string,
  opts: { caseSensitive?: boolean; wholeWord?: boolean } = {},
): { document: VectorDocument; count: number } {
  if (!find) return { document: doc, count: 0 };
  const escaped = find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    opts.wholeWord ? `\\b${escaped}\\b` : escaped,
    opts.caseSensitive ? 'g' : 'gi',
  );
  let count = 0;
  const nodes = doc.nodes.map((node) => {
    if (node.kind !== 'text') return node;
    const text = node.text.replace(pattern, () => {
      count++;
      return replace;
    });
    return text === node.text ? node : { ...node, text, glyphSubpaths: undefined };
  });
  return { document: { ...doc, nodes }, count };
}
