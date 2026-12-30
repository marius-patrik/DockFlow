import { applyGeometryEffect } from '../apply-geometry-effect';
import { evaluateThreeD } from '../evaluate-three-d';
import { mapSubpathPoints } from '../map-subpath-points';
import {
  fillItem,
  type LiveEffect,
  nodeBounds,
  nodeSubpaths,
  type Subpath,
  solidPaint,
  strokeItem,
  type VectorDocument,
} from '../model';
import { offsetSubpaths } from '../offset-subpaths';
import { outlineStrokeSubpaths } from '../outline-stroke-subpaths';
import { paintBaseColor } from '../paint-base-color';
import { shadeColor } from '../shade-color';
import { subpathsBounds } from '../subpaths-bounds';
import { symbolBounds } from '../symbol-bounds';
import { threeDFrontBounds } from '../three-d-front-bounds';
import { transformEffectCopies } from '../transform-effect-copies';
import { evaluateNodes } from './evaluate-nodes';
import type { LeafNode } from './evaluate-types';
import { mapSubpaths } from './map-subpaths';
import { silhouetteNode } from './silhouette-node';
import { toPathNode } from './to-path-node';

export function applyOneEffect(
  doc: VectorDocument,
  node: LeafNode,
  effect: LiveEffect,
): LeafNode[] {
  const subpaths = nodeSubpaths(node);
  const bounds = subpaths.length > 0 ? subpathsBounds(subpaths) : nodeBounds(node);
  if (
    effect.kind === '3d-extrude' ||
    effect.kind === '3d-revolve' ||
    effect.kind === '3d-inflate' ||
    effect.kind === '3d-rotate'
  ) {
    const faces = evaluateThreeD(subpaths, effect);
    const fill = node.appearance.items.find((item) => item.kind === 'fill' && item.visible);
    const baseColor = (fill && paintBaseColor(fill.paint, doc.swatches)) || '#4f8ff7';
    const result: LeafNode[] = faces.map((face) => {
      const faceSubpaths: Subpath[] = [
        { closed: true, anchors: face.points.map((point) => ({ point })) },
      ];
      if (effect.surface === 'wireframe') {
        return toPathNode(node, faceSubpaths, {
          items: [strokeItem(solidPaint(baseColor), 1)],
          opacity: node.appearance.opacity,
        });
      }
      return toPathNode(node, faceSubpaths, {
        items: [fillItem(solidPaint(shadeColor(baseColor, face.shade)))],
        opacity: node.appearance.opacity,
      });
    });
    // Map art: symbol artwork scaled onto the front-face bounds.
    const symbol = effect.mapArtSymbolId
      ? doc.symbols.find((s) => s.id === effect.mapArtSymbolId)
      : undefined;
    if (symbol && faces.length > 0) {
      const target = threeDFrontBounds(faces);
      const symbolBoundsBox = symbolBounds(symbol);
      const sx = target.width / Math.max(1, symbolBoundsBox.width);
      const sy = target.height / Math.max(1, symbolBoundsBox.height);
      for (const entry of evaluateNodes(doc, symbol.nodes, { opacity: 1 })) {
        const mapped = mapSubpaths(nodeSubpaths(entry.node), (p) => ({
          x: target.x + (p.x - symbolBoundsBox.x) * sx,
          y: target.y + (p.y - symbolBoundsBox.y) * sy,
        }));
        result.push(toPathNode(entry.node, mapped));
      }
    }
    return result;
  }
  const geometry = applyGeometryEffect(subpaths, effect, bounds);
  if (geometry) {
    if (effect.kind === 'scribble') {
      const stroke = node.appearance.items.find((item) => item.kind === 'stroke');
      const fill = node.appearance.items.find((item) => item.kind === 'fill');
      const paint = stroke?.paint ?? fill?.paint ?? solidPaint('#1c1c1e');
      return [
        toPathNode(node, geometry, {
          items: [strokeItem(paint, effect.strokeWidth)],
          opacity: node.appearance.opacity,
        }),
      ];
    }
    const result = [toPathNode(node, geometry)];
    if (effect.kind === 'puppet-warp' && effect.showMesh) {
      const divisions = effect.density === 'more' ? 12 : effect.density === 'fewer' ? 4 : 8;
      const mesh: Subpath[] = [];
      for (let i = 0; i <= divisions; i++) {
        const t = i / divisions;
        mesh.push({
          closed: false,
          anchors: [
            { point: { x: bounds.x + t * bounds.width, y: bounds.y } },
            { point: { x: bounds.x + t * bounds.width, y: bounds.y + bounds.height } },
          ],
        });
        mesh.push({
          closed: false,
          anchors: [
            { point: { x: bounds.x, y: bounds.y + t * bounds.height } },
            { point: { x: bounds.x + bounds.width, y: bounds.y + t * bounds.height } },
          ],
        });
      }
      result.push(
        toPathNode(node, mesh, {
          items: [strokeItem(solidPaint('#868e96'), 0.5)],
          opacity: 0.6,
        }),
      );
    }
    return result;
  }
  switch (effect.kind) {
    case 'transform':
      return transformEffectCopies(subpaths, effect, bounds).map((copy) => toPathNode(node, copy));
    case 'drop-shadow': {
      const shifted = mapSubpathPoints(subpaths, (p) => ({
        x: p.x + effect.offsetX,
        y: p.y + effect.offsetY,
      }));
      const layers = [0, effect.blur / 2, -effect.blur / 2].map((spread, index) =>
        silhouetteNode(
          node,
          offsetSubpaths(shifted, spread),
          effect.color,
          effect.opacity * (index === 0 ? 0.7 : 0.25),
        ),
      );
      return [...layers, node];
    }
    case 'outer-glow':
      return [
        silhouetteNode(
          node,
          offsetSubpaths(subpaths, effect.blur),
          effect.color,
          effect.opacity * 0.6,
        ),
        silhouetteNode(
          node,
          offsetSubpaths(subpaths, effect.blur / 2),
          effect.color,
          effect.opacity * 0.5,
        ),
        node,
      ];
    case 'inner-glow':
      return [
        node,
        silhouetteNode(
          node,
          offsetSubpaths(subpaths, -effect.blur),
          effect.color,
          effect.opacity * 0.45,
        ),
      ];
    case 'feather':
      return [
        silhouetteNode(node, offsetSubpaths(subpaths, effect.radius), '#000000', 0.18),
        silhouetteNode(node, offsetSubpaths(subpaths, effect.radius / 2), '#000000', 0.22),
        { ...node, appearance: { ...node.appearance, opacity: node.appearance.opacity * 0.92 } },
      ];
    case 'outline-object':
      return [
        {
          ...node,
          appearance: {
            ...node.appearance,
            items: node.appearance.items.map((item) =>
              item.kind === 'fill'
                ? { ...strokeItem(item.paint, 1.5), id: item.id, opacity: item.opacity }
                : item,
            ),
          },
        },
      ];
    case 'outline-stroke': {
      const stroke = node.appearance.items.find((item) => item.kind === 'stroke' && item.visible);
      const weight = stroke?.stroke?.weight ?? 1.5;
      return [
        toPathNode(node, outlineStrokeSubpaths(subpaths, weight), {
          items: [fillItem(stroke?.paint ?? solidPaint('#1c1c1e'))],
          opacity: node.appearance.opacity,
        }),
      ];
    }
    default:
      // Rasterize / SVG filter: parameters ride the appearance stack;
      // vector evaluation is the identity (raster pipeline is §17 rest).
      return [node];
  }
}
