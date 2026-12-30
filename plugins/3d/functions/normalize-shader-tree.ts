import { normalizeShaderNode } from './normalize-shader-node';
import type {
  BlenderNodeGroup,
  BlenderShaderLink,
  BlenderShaderNode,
  BlenderShaderNodeTree,
} from './scene-types';
import { validateShaderLink } from './validate-shader-link';

/** Junk-tolerant tree normalisation: unknown nodes dropped,
 * duplicate ids dropped, links to missing nodes/sockets or with
 * incompatible types dropped, one link per input socket. */
export function normalizeShaderTree(
  value: unknown,
  groups: BlenderNodeGroup[] = [],
  owner?: BlenderNodeGroup,
): BlenderShaderNodeTree {
  const raw = (value ?? {}) as Partial<BlenderShaderNodeTree>;
  const nodes: BlenderShaderNode[] = [];
  const seen = new Set<string>();
  for (const [index, item] of (Array.isArray(raw.nodes) ? raw.nodes : []).slice(0, 512).entries()) {
    const node = normalizeShaderNode(item, index, groups, owner);
    if (!node || seen.has(node.id)) continue;
    seen.add(node.id);
    nodes.push(node);
  }
  const links: BlenderShaderLink[] = [];
  const usedInputs = new Set<string>();
  for (const [index, item] of (Array.isArray(raw.links) ? raw.links : [])
    .slice(0, 2048)
    .entries()) {
    const link = item as Partial<BlenderShaderLink>;
    if (
      typeof link.fromNode !== 'string' ||
      typeof link.toNode !== 'string' ||
      typeof link.fromSocket !== 'string' ||
      typeof link.toSocket !== 'string'
    )
      continue;
    const key = `${link.toNode}:${link.toSocket}`;
    if (usedInputs.has(key)) continue;
    const check = validateShaderLink(
      { nodes, links },
      link as BlenderShaderLink,
      true,
      groups,
      owner,
    );
    if (check) continue;
    usedInputs.add(key);
    links.push({
      id: typeof link.id === 'string' && link.id ? link.id.slice(0, 100) : `link:${index}`,
      fromNode: link.fromNode,
      fromSocket: link.fromSocket,
      toNode: link.toNode,
      toSocket: link.toSocket,
    });
  }
  return { nodes, links };
}
