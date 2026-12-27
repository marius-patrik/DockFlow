import { evaluateDocument } from './evaluate';
import {
  type BlendMode,
  newId,
  type VectorDocument,
  type VectorNode,
} from './model';

/**
 * Masks + transparency (parity §16): clipping groups, opacity masks,
 * blend-mode math and transparency flattening. Pure functions shared
 * by panel and server so MCP agents get identical semantics.
 */

/** Make clipping mask: topmost selected object clips the rest (Ctrl+7). */
export function makeClippingMask(doc: VectorDocument, ids: string[]): VectorDocument {
  const selected = doc.nodes.filter((n) => ids.includes(n.id));
  if (selected.length < 2) return doc;
  const group: VectorNode = {
    kind: 'group',
    id: newId('clip-group'),
    name: 'Clipping group',
    clip: true,
    children: selected,
    appearance: { items: [], opacity: 1 },
    visible: true,
    locked: false,
  };
  const firstIndex = doc.nodes.findIndex((n) => ids.includes(n.id));
  const nodes = doc.nodes.filter((n) => !ids.includes(n.id));
  nodes.splice(Math.max(0, firstIndex), 0, group);
  return { ...doc, nodes };
}

export function releaseClippingMask(doc: VectorDocument, ids: string[]): VectorDocument {
  const release = (node: VectorNode): VectorNode[] => {
    if (node.kind === 'group' && node.clip && ids.includes(node.id)) return node.children;
    if (node.kind === 'group') return [{ ...node, children: node.children.flatMap(release) }];
    return [node];
  };
  return { ...doc, nodes: doc.nodes.flatMap(release) };
}

/**
 * Make opacity mask: topmost selected object becomes the mask artwork,
 * the rest are grouped under it (Transparency panel Make Mask).
 */
export function makeOpacityMask(doc: VectorDocument, ids: string[]): VectorDocument {
  const selected = doc.nodes.filter((n) => ids.includes(n.id));
  if (selected.length < 2) return doc;
  const maskNode = selected[selected.length - 1];
  const group: VectorNode = {
    kind: 'group',
    id: newId('opacity-mask-group'),
    name: 'Opacity mask group',
    children: selected.slice(0, -1),
    opacityMask: { nodes: [maskNode], clip: true, invert: false, linked: true },
    appearance: { items: [], opacity: 1 },
    visible: true,
    locked: false,
  };
  const firstIndex = doc.nodes.findIndex((n) => ids.includes(n.id));
  const nodes = doc.nodes.filter((n) => !ids.includes(n.id));
  nodes.splice(Math.max(0, firstIndex), 0, group);
  return { ...doc, nodes };
}

export function releaseOpacityMask(doc: VectorDocument, ids: string[]): VectorDocument {
  const release = (node: VectorNode): VectorNode[] => {
    if (node.kind === 'group' && node.opacityMask && ids.includes(node.id)) {
      return [...node.children, ...node.opacityMask.nodes];
    }
    if (node.kind === 'group') return [{ ...node, children: node.children.flatMap(release) }];
    return [node];
  };
  return { ...doc, nodes: doc.nodes.flatMap(release) };
}

export function setOpacityMaskOptions(
  doc: VectorDocument,
  id: string,
  options: Partial<{ clip: boolean; invert: boolean; linked: boolean }>,
): VectorDocument {
  const mapNode = (node: VectorNode): VectorNode => {
    if (node.kind === 'group') {
      return {
        ...node,
        children: node.children.map(mapNode),
        opacityMask:
          node.id === id && node.opacityMask
            ? { ...node.opacityMask, ...options }
            : node.opacityMask,
      };
    }
    return node;
  };
  return { ...doc, nodes: doc.nodes.map(mapNode) };
}

/** Set object opacity / blend mode / isolation / knockout (Transparency panel). */
export function setTransparency(
  doc: VectorDocument,
  ids: string[],
  patch: Partial<{
    opacity: number;
    blendMode: BlendMode;
    isolateBlending: boolean;
    knockoutGroup: boolean;
    knockout: boolean;
  }>,
): VectorDocument {
  const mapNode = (node: VectorNode): VectorNode => {
    const mapped =
      node.kind === 'group' ? { ...node, children: node.children.map(mapNode) } : node;
    if (!ids.includes(node.id)) return mapped;
    return {
      ...mapped,
      appearance: {
        ...mapped.appearance,
        ...(patch.opacity !== undefined
          ? { opacity: Math.min(1, Math.max(0, patch.opacity)) }
          : {}),
        ...(patch.blendMode !== undefined ? { blendMode: patch.blendMode } : {}),
        ...(patch.isolateBlending !== undefined
          ? { isolateBlending: patch.isolateBlending }
          : {}),
        ...(patch.knockoutGroup !== undefined ? { knockoutGroup: patch.knockoutGroup } : {}),
        ...(patch.knockout !== undefined ? { knockout: patch.knockout } : {}),
      },
    };
  };
  return { ...doc, nodes: doc.nodes.map(mapNode) };
}

/**
 * Blend-mode colour math (W3C compositing formulas), channels 0..1.
 * Used by transparency flattening previews and verified against the
 * Canvas2D composite operations the fallback renderer uses.
 */
export function blendChannel(mode: BlendMode, backdrop: number, source: number): number {
  switch (mode) {
    case 'darken':
      return Math.min(backdrop, source);
    case 'multiply':
      return backdrop * source;
    case 'color-burn':
      return source === 0 ? 0 : 1 - Math.min(1, (1 - backdrop) / source);
    case 'lighten':
      return Math.max(backdrop, source);
    case 'screen':
      return backdrop + source - backdrop * source;
    case 'color-dodge':
      return source === 1 ? 1 : Math.min(1, backdrop / (1 - source));
    case 'overlay':
      return backdrop <= 0.5
        ? 2 * backdrop * source
        : 1 - 2 * (1 - backdrop) * (1 - source);
    case 'soft-light': {
      if (source <= 0.5) return backdrop - (1 - 2 * source) * backdrop * (1 - backdrop);
      const d =
        backdrop <= 0.25
          ? ((16 * backdrop - 12) * backdrop + 4) * backdrop
          : Math.sqrt(backdrop);
      return backdrop + (2 * source - 1) * (d - backdrop);
    }
    case 'hard-light':
      return source <= 0.5
        ? 2 * backdrop * source
        : 1 - 2 * (1 - backdrop) * (1 - source);
    case 'difference':
      return Math.abs(backdrop - source);
    case 'exclusion':
      return backdrop + source - 2 * backdrop * source;
    default:
      return source;
  }
}

export type FlattenPreset = 'high' | 'medium' | 'low';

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
            subpaths: [
              { closed: true, anchors: shape.points.map((point) => ({ point })) },
            ],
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
