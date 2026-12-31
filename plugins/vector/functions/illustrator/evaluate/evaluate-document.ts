import { effectiveLayerState } from '../effective-layer-state';
import { solidPaint, strokeItem, type VectorDocument } from '../model';
import { containedAppearanceOverlay } from './contained-appearance-overlay';
import { evaluateNodes } from './evaluate-nodes';
import type { EvaluatedNode } from './evaluate-types';

/** Flatten the whole document to renderable nodes (paint order). */
export function evaluateDocument(
  doc: VectorDocument,
  options: { forPrint?: boolean | undefined } = {},
): EvaluatedNode[] {
  // Layers (§13): hidden layers never render; template layers dim on
  // screen and, with non-printing layers, drop out of print/export;
  // outline layers render stroke-only in the layer colour; layer
  // appearance opacity multiplies contained artwork.
  const result: EvaluatedNode[] = [];
  const layerEntries = new Map<string, EvaluatedNode[]>();
  const layerLastIndex = new Map<string, number>();
  for (const node of doc.nodes) {
    const state = effectiveLayerState(doc, node.layerId);
    if (!state.visible) continue;
    if (options.forPrint && !state.print) continue;
    const layer = doc.layers.find((l) => l.id === node.layerId);
    const opacity =
      (layer?.appearance?.opacity ?? 1) * (state.template ? state.dimImages / 100 : 1);
    const evaluated = evaluateNodes(doc, [node], { opacity });
    if (state.outline) {
      for (const entry of evaluated) {
        result.push({
          ...entry,
          node: {
            ...entry.node,
            appearance: {
              items: [strokeItem(solidPaint(state.color), 1)],
              opacity: entry.node.appearance.opacity,
            },
          },
        });
      }
    } else {
      result.push(...evaluated);
      if (layer?.appearance && !state.outline) {
        const entries = layerEntries.get(layer.id) ?? [];
        entries.push(...evaluated);
        layerEntries.set(layer.id, entries);
        layerLastIndex.set(layer.id, result.length);
      }
    }
  }
  // Layer appearance items paint over that layer's artwork (§7),
  // inserted after the layer's last node so other layers keep order.
  const overlays = [...layerEntries.entries()]
    .map(([layerId, entries]) => {
      const layer = doc.layers.find((l) => l.id === layerId);
      if (!layer?.appearance) return null;
      const overlay = containedAppearanceOverlay(
        entries,
        layer.appearance,
        layer.appearance.opacity,
        `${layer.id}-layer-appearance`,
        `${layer.name} appearance`,
        { opacity: 1 },
      );
      return overlay.length ? { at: layerLastIndex.get(layerId) ?? result.length, overlay } : null;
    })
    .filter((entry): entry is { at: number; overlay: EvaluatedNode[] } => entry !== null)
    .sort((a, b) => b.at - a.at);
  for (const { at, overlay } of overlays) result.splice(at, 0, ...overlay);
  return result;
}
