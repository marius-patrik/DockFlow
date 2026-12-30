import type {
  Appearance,
  VectorDocument,
  VectorNode,
} from './model';
/**
 * Brushes-panel "Select All Unused" (parity §11): ids of brush
 * definitions no artwork references, in panel (document) order.
 * A reference anywhere the document can carry one counts as used —
 * node appearance (including group children and opacity-mask artwork),
 * repeat containers, symbol definitions, graphic styles, layer and
 * default appearance, and other brushes' artwork — so selecting or
 * deleting the result never breaks a live stroke. A brush whose own
 * artwork references itself does not keep itself alive.
 */
export function unusedBrushIds(doc: VectorDocument): string[] {
  const used = new Set<string>();
  const scanAppearance = (appearance: Appearance | undefined, ownerBrushId?: string) => {
    for (const item of appearance?.items ?? []) {
      if (item.brushId && item.brushId !== ownerBrushId) used.add(item.brushId);
    }
  };
  const scanNodes = (roots: VectorNode[]) => {
    const stack = [...roots];
    while (stack.length > 0) {
      const node = stack.pop();
      if (!node) continue;
      scanAppearance(node.appearance);
      if (node.kind === 'group') {
        if (node.repeat?.brushId) used.add(node.repeat.brushId);
        stack.push(...node.children, ...(node.opacityMask?.nodes ?? []));
      }
    }
  };

  scanNodes(doc.nodes);
  for (const symbol of doc.symbols) scanNodes(symbol.nodes);
  for (const style of doc.graphicStyles) scanAppearance(style.appearance);
  for (const layer of doc.layers) scanAppearance(layer.appearance);
  scanAppearance(doc.defaultAppearance);
  for (const brush of doc.brushes) {
    for (const artwork of [
      brush.artwork,
      brush.cornerArtwork,
      brush.startArtwork,
      brush.endArtwork,
    ]) {
      scanAppearance(artwork?.appearance, brush.id);
    }
  }

  const seen = new Set<string>();
  return doc.brushes.flatMap((brush) => {
    if (used.has(brush.id) || seen.has(brush.id)) return [];
    seen.add(brush.id);
    return [brush.id];
  });
}
