import type { BlenderShaderNode, Vec3 } from './scene-types';
import { evaluateNode } from './shader-evaluate-evaluate-node';
import type { Context, Value } from './shader-evaluate-shared';
import { shaderNodeDef } from './shader-node-def';

export function inputValue(
  ctx: Context,
  node: BlenderShaderNode,
  socket: string,
): Value | undefined {
  const link = ctx.tree.links.find((l) => l.toNode === node.id && l.toSocket === socket);
  if (link) {
    const from = ctx.tree.nodes.find((n) => n.id === link.fromNode);
    if (from) return evaluateNode(ctx, from).get(link.fromSocket);
  }
  const def = shaderNodeDef(node.type)?.inputs.find((s) => s.name === socket);
  if (!def || def.type === 'shader') return undefined;
  const raw = node.inputs[socket] ?? def.default ?? 0;
  if (def.type === 'float') return { kind: 'float', value: raw as number };
  return { kind: def.type, value: raw as Vec3 };
}
