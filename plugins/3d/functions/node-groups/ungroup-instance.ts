import { normalizeShaderTree } from '../normalize-shader-tree';
import type {
  BlenderSceneDocument,
  BlenderShaderLink,
  BlenderShaderNode,
  BlenderShaderNodeTree,
  Vec3,
} from '../scene-types';
import { normalizeNodeGroups } from './normalize-node-groups';
import { requireGroup } from './require-group';
import { requireMaterial } from './require-material';

/** Expand one instance inline in its material tree (ungroup). */
export function ungroupInstance(
  document: BlenderSceneDocument,
  materialId: string,
  nodeId: string,
): BlenderShaderNodeTree {
  const groups = normalizeNodeGroups(document);
  const material = requireMaterial(document, materialId);
  if (!material.nodeTree) throw new Error('Material has no node tree');
  const tree = normalizeShaderTree(material.nodeTree, groups);
  const instance = tree.nodes.find((n) => n.id === nodeId && n.type === 'group');
  if (!instance) throw new Error('Group instance not found');
  const group = requireGroup(document, String(instance.props.groupId ?? ''));
  const inner = normalizeShaderTree(group.tree, groups, group);
  const inputNode = inner.nodes.find((n) => n.type === 'groupInput');
  const outputNode = inner.nodes.find((n) => n.type === 'groupOutput');
  const suffix = `:${Date.now().toString(36)}`;
  const idMap = new Map<string, string>();
  const nodes: BlenderShaderNode[] = tree.nodes.filter((n) => n.id !== nodeId);
  for (const node of inner.nodes) {
    if (node.type === 'groupInput' || node.type === 'groupOutput') continue;
    const copy = structuredClone(node);
    copy.id = `${node.id}${suffix}`;
    copy.x += instance.x;
    copy.y += instance.y;
    idMap.set(node.id, copy.id);
    nodes.push(copy);
  }
  const links: BlenderShaderLink[] = [];
  for (const link of inner.links) {
    if (inputNode && link.fromNode === inputNode.id) {
      const outside = tree.links.find((l) => l.toNode === nodeId && l.toSocket === link.fromSocket);
      if (outside)
        links.push({
          id: `${link.id}${suffix}`,
          fromNode: outside.fromNode,
          fromSocket: outside.fromSocket,
          toNode: idMap.get(link.toNode) as string,
          toSocket: link.toSocket,
        });
      else {
        const target = nodes.find((n) => n.id === idMap.get(link.toNode));
        if (target && instance.inputs[link.fromSocket] !== undefined)
          target.inputs[link.toSocket] = structuredClone(instance.inputs[link.fromSocket]) as
            | number
            | Vec3;
      }
    } else if (outputNode && link.toNode === outputNode.id) {
      for (const outside of tree.links.filter(
        (l) => l.fromNode === nodeId && l.fromSocket === link.toSocket,
      ))
        links.push({
          id: `${outside.id}${suffix}`,
          fromNode: idMap.get(link.fromNode) as string,
          fromSocket: link.fromSocket,
          toNode: outside.toNode,
          toSocket: outside.toSocket,
        });
    } else if (idMap.has(link.fromNode) && idMap.has(link.toNode)) {
      links.push({
        ...link,
        id: `${link.id}${suffix}`,
        fromNode: idMap.get(link.fromNode) as string,
        toNode: idMap.get(link.toNode) as string,
      });
    }
  }
  for (const link of tree.links) {
    if (link.fromNode !== nodeId && link.toNode !== nodeId) links.push({ ...link });
  }
  material.nodeTree = normalizeShaderTree({ nodes, links }, groups);
  return material.nodeTree;
}
