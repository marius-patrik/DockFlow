import type { BlenderSceneDocument } from '../scene-types';
import { cloneBuffer } from './clone-buffer';
import type { CompositorBuffer, CompositorEvaluation } from './compositor-catalogue';
import { evaluateNode } from './evaluate-node';
import { makeBuffer } from './make-buffer';
import { mapPixels } from './map-pixels';
import { normalizeRender } from './normalize-render';

/** Topological compositor evaluation over a capped RGBA buffer.
 * Cycles are reported and broken, never looped. */
export function evaluateCompositor(
  document: BlenderSceneDocument,
  options: {
    frame?: number | undefined;
    width?: number | undefined;
    height?: number | undefined;
    input?: CompositorBuffer | undefined;
  } = {},
): CompositorEvaluation {
  const settings = normalizeRender(document);
  const width = Math.min(256, Math.max(1, Math.round(options.width ?? 64)));
  const height = Math.min(256, Math.max(1, Math.round(options.height ?? 36)));
  const frame = options.frame ?? settings.output.frameStart;
  const base =
    options.input && options.input.width === width && options.input.height === height
      ? cloneBuffer(options.input)
      : mapPixels(makeBuffer(width, height), (_r, _g, _b, _a, x, y) => [
          width <= 1 ? 0 : x / (width - 1),
          height <= 1 ? 0 : y / (height - 1),
          0.25,
          1,
        ]);
  const warnings: string[] = [];
  if (!settings.compositor.useNodes)
    warnings.push('Compositor useNodes is off; graph still evaluated for preview.');
  const nodes = new Map(settings.compositor.nodes.map((node) => [node.id, node]));
  const outputs = new Map<string, CompositorBuffer>();
  const visiting = new Set<string>();
  const evaluated: string[] = [];
  const evaluate = (nodeId: string): CompositorBuffer => {
    const cached = outputs.get(nodeId);
    if (cached) return cached;
    const node = nodes.get(nodeId);
    if (!node) return base;
    if (visiting.has(nodeId)) {
      warnings.push(`Compositor cycle through ${node.name}; broken with the render input.`);
      return base;
    }
    visiting.add(nodeId);
    const inputs = new Map<string, CompositorBuffer>();
    for (const link of settings.compositor.links.filter((l) => l.toNodeId === nodeId)) {
      inputs.set(link.toSocket, evaluate(link.fromNodeId));
    }
    visiting.delete(nodeId);
    const result = node.mute
      ? cloneBuffer(inputs.values().next().value ?? base)
      : evaluateNode(node, inputs, base, frame, warnings);
    outputs.set(nodeId, result);
    evaluated.push(node.id);
    return result;
  };
  const outputNode =
    settings.compositor.nodes.find((node) => node.type === 'composite') ??
    settings.compositor.nodes.find((node) => node.type === 'viewer') ??
    settings.compositor.nodes[settings.compositor.nodes.length - 1];
  const buffer = outputNode ? evaluate(outputNode.id) : base;
  const sum = [0, 0, 0, 0];
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < buffer.data.length; i++) {
    const value = buffer.data[i]!;
    sum[i % 4] = (sum[i % 4] ?? 0) + value;
    if (i % 4 < 3) {
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  const pixels = Math.max(1, width * height);
  return {
    width,
    height,
    meanColor: sum.map((value) => value / pixels) as [number, number, number, number],
    minValue: Number.isFinite(min) ? min : 0,
    maxValue: Number.isFinite(max) ? max : 0,
    evaluatedNodes: evaluated,
    warnings: [...new Set(warnings)],
    buffer,
  };
}
