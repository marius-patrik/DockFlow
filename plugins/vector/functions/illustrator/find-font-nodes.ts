import type { VectorDocument } from './model';

/** Find Font: every text node using a family (for replace-all). */
export function findFontNodes(doc: VectorDocument, family: string): string[] {
  return doc.nodes
    .filter((n) => n.kind === 'text' && (n.character?.fontFamily ?? 'Noto Sans') === family)
    .map((n) => n.id);
}
