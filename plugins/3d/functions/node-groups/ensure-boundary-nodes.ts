import { createShaderNode } from '../create-shader-node';
import type { BlenderShaderNodeTree } from '../scene-types';

/** Ensures the tree holds exactly the group in/out boundary nodes
 * (first of each kept, extras dropped with their links). */
export function ensureBoundaryNodes(tree: BlenderShaderNodeTree): BlenderShaderNodeTree {
  let input = tree.nodes.find((n) => n.type === 'groupInput');
  let output = tree.nodes.find((n) => n.type === 'groupOutput');
  if (!input) {
    input = createShaderNode('groupInput', -320, 0, 'node:group-input');
    tree.nodes.unshift(input);
  }
  if (!output) {
    output = createShaderNode('groupOutput', 640, 0, 'node:group-output');
    tree.nodes.push(output);
  }
  const keep = new Set([input.id, output.id]);
  tree.nodes = tree.nodes.filter(
    (n) => (n.type !== 'groupInput' && n.type !== 'groupOutput') || keep.has(n.id),
  );
  const ids = new Set(tree.nodes.map((n) => n.id));
  tree.links = tree.links.filter((l) => ids.has(l.fromNode) && ids.has(l.toNode));
  return tree;
}
