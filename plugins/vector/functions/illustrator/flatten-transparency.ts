import { evaluateDocument } from './evaluate';
import type { FlattenPreset } from './masks';
import { newId, type VectorDocument, type VectorNode } from './model';

/**
 * Flatten transparency: evaluate brushes/symbols/groups to plain nodes
 * and bake object opacity into appearance items. Blend modes and
 * clipping/mask geometry are preserved as data (vector flattening);
 * raster balance presets are recorded in the result name.
 */
export function flattenTransparency(
  doc: VectorDocument,
  preset: FlattenPreset = 'high',
): VectorDocument {
  const evaluated = evaluateDocument(doc);
  const nodes: VectorNode[] = evaluated.map((entry) => {
    const node = entry.node;
    if (entry.clipPolygons || entry.maskShapes) {
      // Keep masked/clipped artwork as a live group so geometry survives.
      const children: VectorNode[] = [node];
      if (entry.clipPolygons) {
        children.push({
          kind: 'path',
          id: newId('clip-path'),
          name: 'Clipping path',
          subpaths: entry.clipPolygons.map((points) => ({
            closed: true,
            anchors: points.map((point) => ({ point })),
          })),
          appearance: { items: [], opacity: 1 },
          visible: true,
          locked: false,
        });
        return {
          kind: 'group',
          id: newId('flattened-clip'),
          name: `Flattened (${preset})`,
          clip: true,
          children,
          appearance: { items: [], opacity: 1 },
          visible: true,
          locked: false,
        };
      }
      return {
        kind: 'group',
        id: newId('flattened-mask'),
        name: `Flattened (${preset})`,
        children,
        opacityMask: {
          nodes: (entry.maskShapes ?? []).map((shape) => ({
            kind: 'path' as const,
            id: newId('mask-shape'),
            name: 'Mask shape',
            subpaths: [{ closed: true, anchors: shape.points.map((point) => ({ point })) }],
            appearance: {
              items: [
                {
                  id: newId('fill'),
                  kind: 'fill' as const,
                  paint: {
                    type: 'solid' as const,
                    color: `rgb(${Math.round(shape.luminance * 255)},${Math.round(shape.luminance * 255)},${Math.round(shape.luminance * 255)})`,
                  },
                  opacity: shape.opacity,
                  blendMode: 'normal' as const,
                  visible: true,
                },
              ],
              opacity: 1,
            },
            visible: true,
            locked: false,
          })),
          clip: entry.maskClip ?? true,
          invert: entry.maskInvert ?? false,
          linked: true,
        },
        appearance: { items: [], opacity: 1 },
        visible: true,
        locked: false,
      };
    }
    return node;
  });
  return { ...doc, nodes };
}
