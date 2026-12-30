import { DIAGRAM_STYLE_PRESETS } from './diagram-style-presets';
import type { VisualModel } from './types';

/** Apply a style preset to every node and edge, returning a new model.
 * Unknown preset ids fall back to the theme preset (colours cleared),
 * so a stale setting can never leave a diagram half-styled. */
export function applyDiagramStylePreset(model: VisualModel, presetId: string): VisualModel {
  const preset =
    DIAGRAM_STYLE_PRESETS.find((candidate) => candidate.id === presetId) ??
    DIAGRAM_STYLE_PRESETS[0]!;
  return {
    ...model,
    nodes: model.nodes.map((node) => ({
      ...node,
      fill: node.shape === 'group' ? preset.groupFill : preset.nodeFill,
      stroke: preset.nodeStroke,
      textColor: preset.textColor,
    })),
    edges: model.edges.map((edge) => ({
      ...edge,
      stroke: preset.edgeStroke,
      routing: preset.routing ?? edge.routing,
    })),
  };
}
