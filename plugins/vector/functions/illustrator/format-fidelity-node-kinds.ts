export function nodeKinds(doc: Record<string, unknown>, kinds: string[]): unknown[] {
  const nodes = Array.isArray(doc.nodes) ? doc.nodes : [];
  return nodes.filter(
    (n) => n && typeof n === 'object' && kinds.includes(String((n as { kind?: unknown }).kind)),
  );
}
