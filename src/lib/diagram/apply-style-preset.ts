import { DIAGRAM_STYLE_PRESETS } from './style-presets';
import type { VisualModel } from './types';

/** Apply a named style preset to a whole diagram model. Positions,
 * labels, shapes, comments and preserved code lines are untouched;
 * an unknown preset id returns the model unchanged. */
export function applyDiagramStylePreset(model: VisualModel, presetId: string): VisualModel {
  const preset = DIAGRAM_STYLE_PRESETS.find((candidate) => candidate.id === presetId);
  if (!preset) return model;
  return {
    ...model,
    nodes: model.nodes.map((node) => {
      const style = node.shape === 'group' ? preset.group : preset.node;
      return {
        ...node,
        fill: style.fill,
        stroke: style.stroke,
        textColor: style.textColor,
      };
    }),
    edges: model.edges.map((edge) => ({ ...edge, stroke: preset.edge.stroke })),
  };
}
