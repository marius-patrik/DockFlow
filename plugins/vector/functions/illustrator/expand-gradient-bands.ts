import { gradientColorAt } from './gradient-color-at';
import { newId, nodeBounds, nodeSubpaths, type Vec, type VectorNode } from './model';

/**
 * Expand a gradient fill to band objects: linear bands along the
 * gradient angle (axis-aligned bands clipped by construction to the
 * bounds for 0/90-degree gradients; other angles band along the
 * dominant axis), radial concentric rings. Each band is the object's
 * subpaths clipped to its slice by construction for rectangles and
 * bounds-sliced for other shapes via even-odd ring pairs.
 */
export function expandGradientBands(node: VectorNode, count: number): VectorNode[] | null {
  const fill = node.appearance.items.find(
    (item) => item.kind === 'fill' && item.visible && item.paint.type === 'gradient',
  );
  if (fill?.paint.type !== 'gradient') return null;
  const gradient = fill.paint;
  const bands = Math.min(256, Math.max(2, Math.round(count) || 16));
  const bounds = nodeBounds(node);
  const subpaths = nodeSubpaths(node).filter((sp) => sp.closed);
  if (subpaths.length === 0 || bounds.width <= 0 || bounds.height <= 0) return null;
  const nodes: VectorNode[] = [];
  const bandAppearance = (t: number): VectorNode['appearance'] => ({
    ...node.appearance,
    items: node.appearance.items.map((item) =>
      item === fill
        ? { ...item, paint: { type: 'solid' as const, color: gradientColorAt(gradient, t) } }
        : item,
    ),
  });
  if (gradient.gradientType === 'radial') {
    for (let i = bands - 1; i >= 0; i--) {
      const t = (i + 0.5) / bands;
      const insetX = (bounds.width / 2) * (i / bands);
      const insetY = (bounds.height / 2) * (i / bands);
      const ring: Vec[] = [];
      for (let step = 0; step < 48; step++) {
        const angle = (step / 48) * Math.PI * 2;
        ring.push({
          x: bounds.x + bounds.width / 2 + Math.cos(angle) * (bounds.width / 2 - insetX),
          y: bounds.y + bounds.height / 2 + Math.sin(angle) * (bounds.height / 2 - insetY),
        });
      }
      nodes.push({
        kind: 'group',
        id: newId('group'),
        name: `${node.name} gradient ${i + 1}`,
        clip: true,
        children: [
          {
            kind: 'path',
            id: newId('path'),
            name: `ring ${i + 1}`,
            subpaths: [{ closed: true, anchors: ring.map((point) => ({ point })) }],
            appearance: bandAppearance(t),
            visible: true,
            locked: false,
            layerId: node.layerId,
          },
          {
            kind: 'path',
            id: newId('path'),
            name: 'clip',
            subpaths,
            fillRule: 'evenodd',
            appearance: node.appearance,
            visible: true,
            locked: false,
            layerId: node.layerId,
          },
        ],
        appearance: { items: [], opacity: 1 },
        visible: true,
        locked: false,
        layerId: node.layerId,
      });
    }
    return nodes;
  }
  const angle = ((gradient.angle % 360) + 360) % 360;
  const horizontal = angle < 45 || angle > 315 || (angle > 135 && angle < 225);
  const reversed = angle > 90 && angle < 270;
  for (let i = 0; i < bands; i++) {
    const t = (i + 0.5) / bands;
    const slice = reversed ? bands - 1 - i : i;
    const rect = horizontal
      ? {
          x: bounds.x + (bounds.width * slice) / bands,
          y: bounds.y,
          width: bounds.width / bands,
          height: bounds.height,
        }
      : {
          x: bounds.x,
          y: bounds.y + (bounds.height * slice) / bands,
          width: bounds.width,
          height: bounds.height / bands,
        };
    // Each band is a clipping group: the slice rectangle clipped by
    // the object's own outline, exact for arbitrary artwork.
    nodes.push({
      kind: 'group',
      id: newId('group'),
      name: `${node.name} gradient ${i + 1}`,
      clip: true,
      children: [
        {
          kind: 'path',
          id: newId('path'),
          name: `band ${i + 1}`,
          subpaths: [
            {
              closed: true,
              anchors: [
                { point: { x: rect.x, y: rect.y } },
                { point: { x: rect.x + rect.width, y: rect.y } },
                { point: { x: rect.x + rect.width, y: rect.y + rect.height } },
                { point: { x: rect.x, y: rect.y + rect.height } },
              ],
            },
          ],
          appearance: bandAppearance(t),
          visible: true,
          locked: false,
          layerId: node.layerId,
        },
        {
          kind: 'path',
          id: newId('path'),
          name: 'clip',
          subpaths,
          fillRule: 'evenodd',
          appearance: node.appearance,
          visible: true,
          locked: false,
          layerId: node.layerId,
        },
      ],
      appearance: { items: [], opacity: 1 },
      visible: true,
      locked: false,
      layerId: node.layerId,
    });
  }
  return nodes;
}
