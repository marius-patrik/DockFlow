import type { VisualModel } from './types';

export interface TemplatePreviewShape {
  id: string;
  kind: 'rect' | 'ellipse' | 'diamond';
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  group: boolean;
}

export interface TemplatePreview {
  viewBox: string;
  shapes: TemplatePreviewShape[];
  lines: Array<{ x1: number; y1: number; x2: number; y2: number }>;
}

/** Miniature geometry for a template-gallery preview: absolute node
 * boxes (parent-group offsets folded in), centre-to-centre edge lines
 * and a padded viewBox, all derived from the real template model so
 * the preview is the diagram, shrunk. */
export function diagramTemplatePreview(model: VisualModel): TemplatePreview {
  const byId = new Map(model.nodes.map((node) => [node.id, node]));
  const absolute = (nodeId: string): { x: number; y: number } => {
    let x = 0;
    let y = 0;
    let current = byId.get(nodeId);
    const seen = new Set<string>();
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      x += current.x;
      y += current.y;
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    return { x, y };
  };
  const shapes: TemplatePreviewShape[] = model.nodes.map((node) => {
    const { x, y } = absolute(node.id);
    return {
      id: node.id,
      kind:
        node.shape === 'diamond'
          ? 'diamond'
          : node.shape === 'circle' || node.shape === 'stadium' || node.shape === 'database'
            ? 'ellipse'
            : 'rect',
      x,
      y,
      width: Math.max(node.width, 24),
      height: Math.max(node.height, 20),
      label: node.label,
      group: node.shape === 'group',
    };
  });
  const centre = (nodeId: string): { x: number; y: number } | null => {
    const shape = shapes.find((candidate) => candidate.id === nodeId);
    if (!shape) return null;
    return { x: shape.x + shape.width / 2, y: shape.y + shape.height / 2 };
  };
  const lines = model.edges.flatMap((edge) => {
    const from = centre(edge.source);
    const to = centre(edge.target);
    return from && to ? [{ x1: from.x, y1: from.y, x2: to.x, y2: to.y }] : [];
  });
  const pad = 24;
  const minX = Math.min(0, ...shapes.map((shape) => shape.x)) - pad;
  const minY = Math.min(0, ...shapes.map((shape) => shape.y)) - pad;
  const maxX = Math.max(200, ...shapes.map((shape) => shape.x + shape.width)) + pad;
  const maxY = Math.max(140, ...shapes.map((shape) => shape.y + shape.height)) + pad;
  return {
    viewBox: `${minX} ${minY} ${maxX - minX} ${maxY - minY}`,
    shapes,
    lines,
  };
}
