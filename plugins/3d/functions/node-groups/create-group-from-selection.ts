import { createShaderNode } from '../create-shader-node';
import { normalizeShaderTree } from '../normalize-shader-tree';
import type {
  BlenderNodeGroup,
  BlenderNodeGroupSocket,
  BlenderSceneDocument,
  BlenderShaderLink,
  BlenderShaderNode,
  Vec3,
} from '../scene-types';
import { shaderNodeDefFor } from '../shader-node-def-for';
import { createGroupInstance } from './create-group-instance';
import { newGroupId } from './new-group-id';
import { normalizeNodeGroups } from './normalize-node-groups';
import { requireMaterial } from './require-material';
import { socketDefault } from './socket-default';
import { uniqueGroupName } from './unique-group-name';

/** Selected material nodes become a group; boundary links become
 * interface sockets and the instance is rewired in place. */
export function createGroupFromSelection(
  document: BlenderSceneDocument,
  materialId: string,
  nodeIds: string[],
  name = 'Group',
): BlenderNodeGroup {
  const groups = normalizeNodeGroups(document);
  const material = requireMaterial(document, materialId);
  if (!material.nodeTree) throw new Error('Material has no node tree');
  const tree = normalizeShaderTree(material.nodeTree, groups);
  const selected = tree.nodes.filter(
    (n) =>
      nodeIds.includes(n.id) &&
      n.type !== 'output' &&
      n.type !== 'groupInput' &&
      n.type !== 'groupOutput',
  );
  if (!selected.length) throw new Error('Select at least one node to group');
  const selectedIds = new Set(selected.map((n) => n.id));
  const inputs: BlenderNodeGroupSocket[] = [];
  const outputs: BlenderNodeGroupSocket[] = [];
  const inputName = new Map<string, string>(); // node:socket -> interface name
  const outputName = new Map<string, string>();
  const uniqueSocket = (list: BlenderNodeGroupSocket[], base: string) => {
    const names = new Set(list.map((s) => s.name));
    if (!names.has(base)) return base;
    for (let i = 1; ; i++) if (!names.has(`${base}.${i}`)) return `${base}.${i}`;
  };
  for (const link of tree.links) {
    const fromIn = selectedIds.has(link.fromNode);
    const toIn = selectedIds.has(link.toNode);
    if (!fromIn && toIn) {
      const target = tree.nodes.find((n) => n.id === link.toNode) as BlenderShaderNode;
      const def = shaderNodeDefFor(target, groups)?.inputs.find((s) => s.name === link.toSocket);
      const key = `${link.toNode}:${link.toSocket}`;
      if (!inputName.has(key)) {
        const socketName = uniqueSocket(inputs, link.toSocket);
        inputName.set(key, socketName);
        inputs.push({
          name: socketName,
          type: def?.type ?? 'color',
          ...(def?.type !== 'shader'
            ? {
                default: structuredClone(target.inputs[link.toSocket] ?? def?.default ?? 0) as
                  | number
                  | Vec3,
              }
            : {}),
        });
      }
    }
    if (fromIn && !toIn) {
      const source = tree.nodes.find((n) => n.id === link.fromNode) as BlenderShaderNode;
      const def = shaderNodeDefFor(source, groups)?.outputs.find((s) => s.name === link.fromSocket);
      const key = `${link.fromNode}:${link.fromSocket}`;
      if (!outputName.has(key)) {
        const socketName = uniqueSocket(outputs, link.fromSocket);
        outputName.set(key, socketName);
        outputs.push({
          name: socketName,
          type: def?.type ?? 'color',
          ...(def?.type !== 'shader'
            ? { default: socketDefault(undefined, def?.type ?? 'color') }
            : {}),
        });
      }
    }
  }
  // Unlinked value inputs of selected nodes become interface inputs
  // too, so the instance stays tweakable like Blender's Ctrl+G.
  for (const node of selected) {
    const def = shaderNodeDefFor(node, groups);
    for (const socket of def?.inputs ?? []) {
      if (socket.type === 'shader') continue;
      const key = `${node.id}:${socket.name}`;
      if (inputName.has(key)) continue;
      if (tree.links.some((l) => l.toNode === node.id && l.toSocket === socket.name)) continue;
      const socketName = uniqueSocket(inputs, socket.name);
      inputName.set(key, socketName);
      inputs.push({
        name: socketName,
        type: socket.type,
        default: structuredClone(node.inputs[socket.name] ?? socket.default ?? 0) as number | Vec3,
      });
    }
  }
  const group: BlenderNodeGroup = {
    id: newGroupId(),
    name: uniqueGroupName(groups, name),
    fakeUser: false,
    interface: { inputs, outputs },
    tree: { nodes: [], links: [] },
  };
  const minX = Math.min(...selected.map((n) => n.x));
  const minY = Math.min(...selected.map((n) => n.y));
  const inputNode = createShaderNode('groupInput', minX - 320, minY, 'node:group-input');
  const outputNode = createShaderNode('groupOutput', minX + 640, minY, 'node:group-output');
  outputNode.inputs = {};
  for (const socket of outputs) {
    if (socket.type !== 'shader')
      outputNode.inputs[socket.name] = structuredClone(socket.default ?? 0) as number | Vec3;
  }
  const innerLinks: BlenderShaderLink[] = [];
  for (const link of tree.links) {
    const fromIn = selectedIds.has(link.fromNode);
    const toIn = selectedIds.has(link.toNode);
    if (fromIn && toIn) innerLinks.push({ ...link });
    else if (!fromIn && toIn)
      innerLinks.push({
        id: `link:in:${link.id}`,
        fromNode: inputNode.id,
        fromSocket: inputName.get(`${link.toNode}:${link.toSocket}`) as string,
        toNode: link.toNode,
        toSocket: link.toSocket,
      });
    else if (fromIn && !toIn)
      innerLinks.push({
        id: `link:out:${link.id}`,
        fromNode: link.fromNode,
        fromSocket: link.fromSocket,
        toNode: outputNode.id,
        toSocket: outputName.get(`${link.fromNode}:${link.fromSocket}`) as string,
      });
  }
  for (const [key, socketName] of inputName) {
    const [nodeId, socket] = key.split(/:(.*)/s) as [string, string];
    if (!innerLinks.some((l) => l.toNode === nodeId && l.toSocket === socket))
      innerLinks.push({
        id: `link:in:${nodeId}:${socket}`,
        fromNode: inputNode.id,
        fromSocket: socketName,
        toNode: nodeId,
        toSocket: socket,
      });
  }
  group.tree = {
    nodes: [inputNode, ...structuredClone(selected), outputNode],
    links: innerLinks,
  };
  const instance = createGroupInstance(group, minX, minY);
  const outerLinks: BlenderShaderLink[] = [];
  for (const link of tree.links) {
    const fromIn = selectedIds.has(link.fromNode);
    const toIn = selectedIds.has(link.toNode);
    if (!fromIn && toIn)
      outerLinks.push({
        ...link,
        toNode: instance.id,
        toSocket: inputName.get(`${link.toNode}:${link.toSocket}`) as string,
      });
    else if (fromIn && !toIn)
      outerLinks.push({
        ...link,
        fromNode: instance.id,
        fromSocket: outputName.get(`${link.fromNode}:${link.fromSocket}`) as string,
      });
    else if (!fromIn && !toIn) outerLinks.push({ ...link });
  }
  material.nodeTree = normalizeShaderTree(
    {
      nodes: [...tree.nodes.filter((n) => !selectedIds.has(n.id)), instance],
      links: outerLinks,
    },
    [...groups, group],
  );
  document.nodeGroups = [...groups, group];
  return group;
}
