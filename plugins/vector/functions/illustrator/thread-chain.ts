import type { TextNode, VectorDocument, VectorNode } from './model';

/** Ordered thread chain starting at a node (cycle-safe). */
export function threadChain(doc: VectorDocument, startId: string): TextNode[] {
  const chain: TextNode[] = [];
  const seen = new Set<string>();
  let cursor: VectorNode | undefined = doc.nodes.find((n) => n.id === startId);
  while (cursor && cursor.kind === 'text' && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    chain.push(cursor);
    const nextId = cursor.threadNextId;
    cursor = nextId ? doc.nodes.find((n) => n.id === nextId) : undefined;
  }
  return chain;
}
