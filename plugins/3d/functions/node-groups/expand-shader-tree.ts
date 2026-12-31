import { createShaderNode } from '../create-shader-node';
import { normalizeShaderTree } from '../normalize-shader-tree';
import type {
  BlenderNodeGroup,
  BlenderShaderLink,
  BlenderShaderNode,
  BlenderShaderNodeTree,
  Vec3,
} from '../scene-types';
import { socketsCompatible } from '../sockets-compatible';
import { socketDefault } from './socket-default';
import { MAX_GROUP_DEPTH } from './socket-types';

/** Flatten group instances recursively. Missing/cyclic/too-deep
 * instances expand to nothing; downstream inputs then fall back to
 * their stored defaults. Muted instances bypass input → output. */
export function expandShaderTree(
  tree: BlenderShaderNodeTree,
  groups: BlenderNodeGroup[] = [],
  stack: string[] = [],
): BlenderShaderNodeTree {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const nodes: BlenderShaderNode[] = [];
  const links: BlenderShaderLink[] = [];
  // For each instance: where each output socket now comes from,
  // and where each input socket should be delivered inside.
  const instanceOutputs = new Map<string, Map<string, { node: string; socket: string }>>();
  const instanceInputs = new Map<string, Array<{ socket: string; node: string; to: string }>>();

  for (const node of tree.nodes) {
    if (node.type !== 'group') {
      nodes.push(structuredClone(node));
      continue;
    }
    const group = byId.get(String(node.props.groupId ?? ''));
    if (!group || stack.includes(group.id) || stack.length >= MAX_GROUP_DEPTH) continue;
    const inner = expandShaderTree(normalizeShaderTree(group.tree, groups, group), groups, [
      ...stack,
      group.id,
    ]);
    const prefix = `${node.id}/`;
    const inputNode = inner.nodes.find((n) => n.type === 'groupInput');
    const outputNode = inner.nodes.find((n) => n.type === 'groupOutput');
    const outputs = new Map<string, { node: string; socket: string }>();
    const inputs: Array<{ socket: string; node: string; to: string }> = [];

    if (node.muted) {
      // Bypass: first compatible instance input feeds each output.
      for (const out of group.interface.outputs) {
        const source = group.interface.inputs.find((i) => socketsCompatible(i.type, out.type));
        if (source) outputs.set(out.name, { node: node.id, socket: `__bypass:${source.name}` });
      }
      instanceOutputs.set(node.id, outputs);
      instanceInputs.set(node.id, inputs);
      continue;
    }

    for (const innerNode of inner.nodes) {
      if (innerNode.type === 'groupInput' || innerNode.type === 'groupOutput') continue;
      nodes.push({ ...structuredClone(innerNode), id: prefix + innerNode.id });
    }
    for (const link of inner.links) {
      if (
        inputNode &&
        outputNode &&
        link.fromNode === inputNode.id &&
        link.toNode === outputNode.id
      ) {
        // Direct passthrough: output reads the instance input.
        outputs.set(link.toSocket, { node: node.id, socket: `__bypass:${link.fromSocket}` });
      } else if (inputNode && link.fromNode === inputNode.id) {
        inputs.push({ socket: link.fromSocket, node: prefix + link.toNode, to: link.toSocket });
      } else if (outputNode && link.toNode === outputNode.id) {
        outputs.set(link.toSocket, { node: prefix + link.fromNode, socket: link.fromSocket });
      } else if (
        (!inputNode || link.fromNode !== inputNode.id) &&
        (!outputNode || link.toNode !== outputNode.id)
      ) {
        links.push({
          ...link,
          id: prefix + link.id,
          fromNode: prefix + link.fromNode,
          toNode: prefix + link.toNode,
        });
      }
    }
    // Unlinked group outputs with a stored default on the output
    // node surface through a reroute carrying that value.
    if (outputNode) {
      for (const socket of group.interface.outputs) {
        if (outputs.has(socket.name) || socket.type === 'shader') continue;
        const carrier = createShaderNode(
          'reroute',
          node.x,
          node.y,
          `${prefix}default:${socket.name}`,
        );
        carrier.inputs = {
          Input: structuredClone(
            outputNode.inputs[socket.name] ?? socketDefault(socket.default, socket.type),
          ) as number | Vec3,
        };
        nodes.push(carrier);
        outputs.set(socket.name, { node: carrier.id, socket: 'Output' });
      }
    }
    instanceOutputs.set(node.id, outputs);
    instanceInputs.set(node.id, inputs);
    // Instance input values feed inner consumers when unlinked
    // outside; linked inputs are rewired below.
    for (const target of inputs) {
      const socket = group.interface.inputs.find((i) => i.name === target.socket);
      if (!socket || socket.type === 'shader') continue;
      const carrier = createShaderNode(
        'reroute',
        node.x,
        node.y,
        `${prefix}input:${target.socket}:${target.node}:${target.to}`,
      );
      carrier.inputs = {
        Input: structuredClone(
          node.inputs[target.socket] ?? socketDefault(socket.default, socket.type),
        ) as number | Vec3,
      };
      nodes.push(carrier);
      links.push({
        id: `${carrier.id}:link`,
        fromNode: carrier.id,
        fromSocket: 'Output',
        toNode: target.node,
        toSocket: target.to,
      });
    }
  }

  const nodeIds = new Set(nodes.map((n) => n.id));
  for (const link of tree.links) {
    const fromInstance = instanceOutputs.get(link.fromNode);
    const toTargets = instanceInputs.get(link.toNode);
    if (fromInstance && toTargets) {
      const source = fromInstance.get(link.fromSocket);
      if (!source) continue;
      if (source.socket.startsWith('__bypass:')) {
        // Muted instance feeding another instance: deliver the
        // bypassed input's outside source/value instead.
        const bypassSocket = source.socket.slice('__bypass:'.length);
        const outside = tree.links.find(
          (l) => l.toNode === link.fromNode && l.toSocket === bypassSocket,
        );
        for (const target of toTargets.filter((t) => t.socket === link.toSocket)) {
          if (outside && nodeIds.has(outside.fromNode)) {
            links.push({
              id: `${link.id}:${target.node}`,
              fromNode: outside.fromNode,
              fromSocket: outside.fromSocket,
              toNode: target.node,
              toSocket: target.to,
            });
          }
        }
        continue;
      }
      for (const target of toTargets.filter((t) => t.socket === link.toSocket)) {
        // Replace the default-value carrier link for this input.
        const carrierPrefix = `${link.toNode}/input:${link.toSocket}:`;
        for (let i = links.length - 1; i >= 0; i--) {
          if ((links[i] as BlenderShaderLink).fromNode.startsWith(carrierPrefix))
            links.splice(i, 1);
        }
        links.push({
          id: `${link.id}:${target.node}`,
          fromNode: source.node,
          fromSocket: source.socket,
          toNode: target.node,
          toSocket: target.to,
        });
      }
      continue;
    }
    if (fromInstance) {
      const source = fromInstance.get(link.fromSocket);
      if (!source) continue;
      if (source.socket.startsWith('__bypass:')) {
        const bypassSocket = source.socket.slice('__bypass:'.length);
        const outside = tree.links.find(
          (l) => l.toNode === link.fromNode && l.toSocket === bypassSocket,
        );
        if (outside && nodeIds.has(outside.fromNode)) {
          links.push({ ...link, fromNode: outside.fromNode, fromSocket: outside.fromSocket });
        } else {
          const instance = tree.nodes.find((n) => n.id === link.fromNode);
          const carrier = createShaderNode('reroute', 0, 0, `${link.fromNode}/bypass:${link.id}`);
          carrier.inputs = {
            Input: structuredClone(instance?.inputs[bypassSocket] ?? 0) as number | Vec3,
          };
          nodes.push(carrier);
          nodeIds.add(carrier.id);
          links.push({ ...link, fromNode: carrier.id, fromSocket: 'Output' });
        }
        continue;
      }
      if (nodeIds.has(source.node) && nodeIds.has(link.toNode))
        links.push({ ...link, fromNode: source.node, fromSocket: source.socket });
      continue;
    }
    if (toTargets) {
      const outsideSource = nodeIds.has(link.fromNode)
        ? { node: link.fromNode, socket: link.fromSocket }
        : instanceOutputs.get(link.fromNode)?.get(link.fromSocket);
      if (!outsideSource) continue;
      for (const target of toTargets.filter((t) => t.socket === link.toSocket)) {
        const carrierPrefix = `${link.toNode}/input:${link.toSocket}:`;
        for (let i = links.length - 1; i >= 0; i--) {
          if ((links[i] as BlenderShaderLink).fromNode.startsWith(carrierPrefix))
            links.splice(i, 1);
        }
        links.push({
          id: `${link.id}:${target.node}`,
          fromNode: outsideSource.node,
          fromSocket: outsideSource.socket,
          toNode: target.node,
          toSocket: target.to,
        });
      }
      continue;
    }
    if (nodeIds.has(link.fromNode) && nodeIds.has(link.toNode)) links.push({ ...link });
  }
  // One link per input socket, last wins (rewired links appended last).
  const byInput = new Map<string, BlenderShaderLink>();
  for (const link of links) byInput.set(`${link.toNode}:${link.toSocket}`, link);
  return { nodes, links: [...byInput.values()] };
}
