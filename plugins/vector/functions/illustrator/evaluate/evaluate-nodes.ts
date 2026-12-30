import { applyGeometryEffect } from '../apply-geometry-effect';
import { flattenSubpath, nodeSubpaths, type VectorDocument, type VectorNode } from '../model';
import { subpathsBounds } from '../subpaths-bounds';
import { containedAppearanceOverlay } from './contained-appearance-overlay';
import { evaluateBlend } from './evaluate-blend';
import { evaluateCompoundShape } from './evaluate-compound-shape';
import { evaluateEnvelope } from './evaluate-envelope';
import { evaluateLivePaint } from './evaluate-live-paint';
import { evaluateRepeat } from './evaluate-repeat';
import { evaluateSymbol } from './evaluate-symbol';
import type { Context, EvaluatedNode } from './evaluate-types';
import { maskShapesOf } from './mask-shapes-of';
import { toPathNode } from './to-path-node';
import { withContext } from './with-context';

export function evaluateNodes(
  doc: VectorDocument,
  nodes: VectorNode[],
  ctx: Context,
): EvaluatedNode[] {
  const result: EvaluatedNode[] = [];
  for (const node of nodes) {
    if (!node.visible) continue;
    if (node.kind === 'group') {
      const groupCtx: Context = { ...ctx, opacity: ctx.opacity * node.appearance.opacity };
      if (node.opacityMask) {
        groupCtx.maskShapes = maskShapesOf(node.opacityMask.nodes, doc);
        groupCtx.maskInvert = node.opacityMask.invert;
        groupCtx.maskClip = node.opacityMask.clip;
      }
      let groupResult: EvaluatedNode[];
      if (node.compoundShape) {
        groupResult = evaluateCompoundShape(node, groupCtx);
      } else if (node.livePaint) {
        groupResult = evaluateLivePaint(doc, node, groupCtx);
      } else if (node.envelope) {
        groupResult = evaluateEnvelope(doc, node, groupCtx);
      } else if (node.blend) {
        groupResult = evaluateBlend(doc, node, groupCtx);
      } else if (node.repeat) {
        groupResult = evaluateRepeat(doc, node, groupCtx);
      } else if (node.clip && node.children.length > 0) {
        const clipNode = node.children[node.children.length - 1];
        const clipPolygons = (clipNode ? nodeSubpaths(clipNode) : [])
          .filter((sp) => sp.closed)
          .map((sp) => flattenSubpath(sp));
        const clippedCtx: Context = {
          ...groupCtx,
          clipPolygons: [...(ctx.clipPolygons ?? []), ...clipPolygons],
        };
        groupResult = evaluateNodes(doc, node.children.slice(0, -1), clippedCtx);
        if (node.clipAppearanceRetained) {
          if (clipNode) groupResult.push(...evaluateNodes(doc, [clipNode], groupCtx));
        }
      } else {
        groupResult = evaluateNodes(doc, node.children, groupCtx);
      }
      // Plain/clip group appearance items paint over contained artwork.
      if (!node.compoundShape && !node.livePaint && !node.envelope && !node.blend && !node.repeat) {
        groupResult.push(
          ...containedAppearanceOverlay(
            groupResult,
            node.appearance,
            groupCtx.opacity,
            `${node.id}-group-appearance`,
            `${node.name} appearance`,
            groupCtx,
          ),
        );
      }
      // Group-level live effects map the evaluated contents together.
      const groupEffects = (node.appearance.effects ?? []).filter((effect) => effect.visible);
      for (const effect of groupEffects) {
        const allSubpaths = groupResult.flatMap((entry) => nodeSubpaths(entry.node));
        const bounds = subpathsBounds(allSubpaths);
        const geometryProbe = applyGeometryEffect(allSubpaths, effect, bounds);
        if (geometryProbe) {
          groupResult = groupResult.flatMap((entry) => {
            const subpaths = nodeSubpaths(entry.node);
            const mapped = applyGeometryEffect(subpaths, effect, bounds) ?? subpaths;
            return [{ ...entry, node: toPathNode(entry.node, mapped, entry.node.appearance) }];
          });
        }
      }
      result.push(...groupResult);
      continue;
    }
    if (node.kind === 'symbol') {
      result.push(...evaluateSymbol(doc, node, ctx));
      continue;
    }
    result.push(...withContext(doc, node, ctx));
  }
  return result;
}
