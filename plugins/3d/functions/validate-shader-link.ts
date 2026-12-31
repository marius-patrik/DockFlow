import type { BlenderNodeGroup, BlenderShaderLink, BlenderShaderNodeTree } from './scene-types';
import { shaderNodeDefFor } from './shader-node-def-for';
import { socketsCompatible } from './sockets-compatible';

function reaches(tree: BlenderShaderNodeTree, start: string, target: string): boolean {
  const queue = [start];
  const seen = new Set<string>();
  while (queue.length) {
    const id = queue.pop() as string;
    if (id === target) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const link of tree.links) if (link.fromNode === id) queue.push(link.toNode);
  }
  return false;
}

/** Returns a plain error message, or null when the link is valid. */
export function validateShaderLink(
  tree: BlenderShaderNodeTree,
  link: Omit<BlenderShaderLink, 'id'>,
  skipCycle = false,
  groups: BlenderNodeGroup[] = [],
  owner?: BlenderNodeGroup,
): string | null {
  const from = tree.nodes.find((n) => n.id === link.fromNode);
  const to = tree.nodes.find((n) => n.id === link.toNode);
  if (!from || !to) return 'Link endpoint node not found';
  if (from.id === to.id) return 'A node cannot link to itself';
  const fromDef = shaderNodeDefFor(from, groups, owner);
  const toDef = shaderNodeDefFor(to, groups, owner);
  // Unresolvable group sockets (missing data-block, or group in/out
  // without owner context) keep the link; expansion drops it.
  if (!fromDef || !toDef) return null;
  if ((from.type === 'groupInput' || from.type === 'groupOutput') && !owner && groups.length === 0)
    return null;
  if ((to.type === 'groupInput' || to.type === 'groupOutput') && !owner && groups.length === 0)
    return null;
  const fromSocket = fromDef.outputs.find((s) => s.name === link.fromSocket);
  const toSocket = toDef.inputs.find((s) => s.name === link.toSocket);
  if (!fromSocket) return `Node ${from.name} has no output ${link.fromSocket}`;
  if (!toSocket) return `Node ${to.name} has no input ${link.toSocket}`;
  if (!socketsCompatible(fromSocket.type, toSocket.type))
    return `Cannot link ${fromSocket.type} output to ${toSocket.type} input`;
  if (!skipCycle && reaches(tree, to.id, from.id)) return 'Link would create a cycle';
  return null;
}
