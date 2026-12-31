import type { TextNode, VectorDocument } from './model';

/** Thread ports: in/out port state per threaded node (show-threads data). */
export function threadPorts(
  doc: VectorDocument,
): { nodeId: string; inPort: 'empty' | 'threaded'; outPort: 'empty' | 'threaded' | 'overset' }[] {
  const targets = new Set(
    doc.nodes.flatMap((n) => (n.kind === 'text' && n.threadNextId ? [n.threadNextId] : [])),
  );
  return doc.nodes
    .filter(
      (n): n is TextNode =>
        n.kind === 'text' && (n.mode === 'area' || Boolean(n.threadNextId) || targets.has(n.id)),
    )
    .map((n) => ({
      nodeId: n.id,
      inPort: targets.has(n.id) ? ('threaded' as const) : ('empty' as const),
      outPort: n.threadNextId
        ? ('threaded' as const)
        : n.overflowText
          ? ('overset' as const)
          : ('empty' as const),
    }));
}
