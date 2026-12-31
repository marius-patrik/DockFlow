import { activeArtboard } from './active-artboard';
import { boundsOf } from './bounds-of';
import { cloneNodeWithNewIds } from './clone-node-with-new-ids';
import { type LayerDef, newId, type VectorDocument } from './model';
import type { ClipboardPayload, PasteMode } from './selection';
import { transformNode } from './transform-node';
import { translateMatrix } from './translate-matrix';

/**
 * Paste variants: front (top of stack, offset), back (bottom, offset),
 * in-place (exact position, top), offset (centred on active artboard).
 * Paste-remembers-layers honours the document toggle via layer mapping.
 */
export function pasteClipboard(
  doc: VectorDocument,
  payload: ClipboardPayload,
  mode: PasteMode = 'front',
): { document: VectorDocument; nodeIds: string[] } {
  let next: VectorDocument = structuredClone(doc);
  const layerMap = new Map<string, string>();
  if (next.pasteRemembersLayers) {
    for (const source of payload.layers) {
      const existing = next.layers.find((l) => l.name === source.name);
      if (existing) layerMap.set(source.id, existing.id);
      else {
        const layer: LayerDef = {
          ...structuredClone(source),
          id: newId('layer'),
          locked: source.template,
        };
        next = { ...next, layers: [...next.layers, layer] };
        layerMap.set(source.id, layer.id);
      }
    }
  }
  const board = activeArtboard(next);
  const payloadBounds = boundsOf(payload.nodes);
  const dx =
    mode === 'offset' && payloadBounds
      ? board.x + board.width / 2 - (payloadBounds.x + payloadBounds.width / 2)
      : mode === 'in-place'
        ? 0
        : 12;
  const dy =
    mode === 'offset' && payloadBounds
      ? board.y + board.height / 2 - (payloadBounds.y + payloadBounds.height / 2)
      : mode === 'in-place'
        ? 0
        : 12;
  const copies = payload.nodes.map((node) => {
    const copy = cloneNodeWithNewIds(node);
    copy.layerId = (node.layerId ? layerMap.get(node.layerId) : undefined) ?? next.activeLayerId;
    return dx === 0 && dy === 0 ? copy : transformNode(copy, translateMatrix(dx, dy));
  });
  next = {
    ...next,
    nodes: mode === 'back' ? [...copies, ...next.nodes] : [...next.nodes, ...copies],
  };
  return { document: next, nodeIds: copies.map((c) => c.id) };
}
