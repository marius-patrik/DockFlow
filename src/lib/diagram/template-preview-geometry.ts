import type { ShapeKind, VisualModel } from './types';

export interface TemplatePreviewNode {
  id: string;
  label: string;
  shape: ShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TemplatePreviewEdge {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface TemplatePreviewGeometry {
  viewBox: string;
  nodes: TemplatePreviewNode[];
  edges: TemplatePreviewEdge[];
}

/** Absolute-position geometry for a template's mini preview: group
 * children are offset by their ancestors and the viewBox frames every
 * node with padding, so the preview is the real template layout. */
export function templatePreviewGeometry(model: VisualModel): TemplatePreviewGeometry {
  const byId = new Map(model.nodes.map((node) => [node.id, node]));
  const absolute = (id: string): { x: number; y: number } => {
    const node = byId.get(id);
    if (!node) return { x: 0, y: 0 };
    if (!node.parentId || !byId.has(node.parentId)) return { x: node.x, y: node.y };
    const parent = absolute(node.parentId);
    return { x: parent.x + node.x, y: parent.y + node.y };
  };
  const nodes = model.nodes.map((node) => {
    const position = absolute(node.id);
    return {
      id: node.id,
      label: node.label,
      shape: node.shape,
      x: position.x,
      y: position.y,
      width: node.width,
      height: node.height,
    };
  });
  const centre = new Map(
    nodes.map((node) => [node.id, { x: node.x + node.width / 2, y: node.y + node.height / 2 }]),
  );
  const edges = model.edges.flatMap((edge) => {
    const from = centre.get(edge.source);
    const to = centre.get(edge.target);
    if (!from || !to) return [];
    return [{ id: edge.id, x1: from.x, y1: from.y, x2: to.x, y2: to.y }];
  });
  if (nodes.length === 0) return { viewBox: '0 0 100 60', nodes, edges };
  const pad = 24;
  const minX = Math.min(...nodes.map((node) => node.x)) - pad;
  const minY = Math.min(...nodes.map((node) => node.y)) - pad;
  const maxX = Math.max(...nodes.map((node) => node.x + node.width)) + pad;
  const maxY = Math.max(...nodes.map((node) => node.y + node.height)) + pad;
  return {
    viewBox: `${minX} ${minY} ${maxX - minX} ${maxY - minY}`,
    nodes,
    edges,
  };
}
