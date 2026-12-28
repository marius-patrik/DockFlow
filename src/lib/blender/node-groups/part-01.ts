/** Part 1 of 2 — split from ../node-groups.ts; entry re-exports all parts. */
import type {
  BlenderMaterial,
  BlenderNodeGroup,
  BlenderNodeGroupSocket,
  BlenderSceneDocument,
  BlenderShaderLink,
  BlenderShaderNode,
  BlenderShaderNodeTree,
  BlenderSocketType,
  BlenderSocketValue,
  Vec3,
} from '../scene-types';
import {
  createShaderNode,
  normalizeShaderTree,
  shaderNodeDefFor,
  socketsCompatible,
} from '../shader-nodes';

export const SOCKET_TYPES: BlenderSocketType[] = ['shader', 'color', 'float', 'vector'];
export const MAX_GROUP_DEPTH = 16;

export let groupCounter = 0;
export function newGroupId(): string {
  groupCounter += 1;
  return `group:${Date.now().toString(36)}:${groupCounter}`;
}

export const clampNum = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;

export function socketDefault(
  value: unknown,
  type: BlenderSocketType,
): BlenderSocketValue | undefined {
  if (type === 'shader') return undefined;
  if (type === 'float') return clampNum(value, -1e6, 1e6, 0);
  const fallback: Vec3 = type === 'color' ? [0.8, 0.8, 0.8] : [0, 0, 0];
  if (!Array.isArray(value)) return [...fallback] as Vec3;
  return [0, 1, 2].map((i) => clampNum(value[i], -1e6, 1e6, fallback[i] as number)) as Vec3;
}

export function normalizeGroupSocket(value: unknown): BlenderNodeGroupSocket | null {
  const raw = (value ?? {}) as Partial<BlenderNodeGroupSocket>;
  if (typeof raw.name !== 'string' || !raw.name.trim()) return null;
  const type = SOCKET_TYPES.includes(raw.type as BlenderSocketType)
    ? (raw.type as BlenderSocketType)
    : 'float';
  const min =
    type === 'float' && typeof raw.min === 'number' && Number.isFinite(raw.min)
      ? raw.min
      : undefined;
  const max =
    type === 'float' && typeof raw.max === 'number' && Number.isFinite(raw.max)
      ? raw.max
      : undefined;
  let def = socketDefault(raw.default, type);
  if (typeof def === 'number') def = clampNum(def, min ?? -1e6, max ?? 1e6, def);
  return {
    name: raw.name.trim().slice(0, 100),
    type,
    ...(def !== undefined ? { default: def } : {}),
    ...(typeof raw.tooltip === 'string' && raw.tooltip
      ? { tooltip: raw.tooltip.slice(0, 500) }
      : {}),
    ...(typeof raw.panel === 'string' && raw.panel.trim()
      ? { panel: raw.panel.trim().slice(0, 100) }
      : {}),
    ...(min !== undefined ? { min } : {}),
    ...(max !== undefined ? { max } : {}),
  };
}

export function normalizeSocketList(value: unknown): BlenderNodeGroupSocket[] {
  const seen = new Set<string>();
  const sockets: BlenderNodeGroupSocket[] = [];
  for (const item of (Array.isArray(value) ? value : []).slice(0, 64)) {
    const socket = normalizeGroupSocket(item);
    if (!socket || seen.has(socket.name)) continue;
    seen.add(socket.name);
    sockets.push(socket);
  }
  return sockets;
}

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

export function normalizeNodeGroup(
  value: unknown,
  groups: BlenderNodeGroup[] = [],
): BlenderNodeGroup | null {
  const raw = (value ?? {}) as Partial<BlenderNodeGroup>;
  if (typeof raw.id !== 'string' || !raw.id) return null;
  const group: BlenderNodeGroup = {
    id: raw.id.slice(0, 100),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 200) : 'Group',
    ...(typeof raw.description === 'string' && raw.description
      ? { description: raw.description.slice(0, 1000) }
      : {}),
    fakeUser: raw.fakeUser === true,
    ...(raw.linked && typeof raw.linked.source === 'string' && raw.linked.source
      ? { linked: { source: raw.linked.source.slice(0, 500) } }
      : {}),
    interface: {
      inputs: normalizeSocketList(raw.interface?.inputs),
      outputs: normalizeSocketList(raw.interface?.outputs),
    },
    tree: { nodes: [], links: [] },
  };
  group.tree = ensureBoundaryNodes(normalizeShaderTree(raw.tree, groups, group));
  return group;
}

/** Junk-tolerant document normalisation: unique ids, group trees
 * normalised against the full set so nested instances keep links.
 * Two passes: interfaces first, then trees. */
export function normalizeNodeGroups(document: BlenderSceneDocument): BlenderNodeGroup[] {
  const seen = new Set<string>();
  const groups: BlenderNodeGroup[] = [];
  for (const raw of (document.nodeGroups ?? []).slice(0, 256)) {
    const group = normalizeNodeGroup(raw);
    if (!group || seen.has(group.id)) continue;
    seen.add(group.id);
    groups.push(group);
  }
  for (const group of groups) {
    group.tree = ensureBoundaryNodes(normalizeShaderTree(group.tree, groups, group));
  }
  document.nodeGroups = groups;
  return groups;
}

export function uniqueGroupName(groups: BlenderNodeGroup[], base: string): string {
  const names = new Set(groups.map((g) => g.name));
  if (!names.has(base)) return base;
  for (let i = 1; ; i++) {
    const candidate = `${base}.${String(i).padStart(3, '0')}`;
    if (!names.has(candidate)) return candidate;
  }
}

/** Instance counts per group id across material, group, world and light trees. */
export function nodeGroupUsers(document: BlenderSceneDocument): Map<string, number> {
  const users = new Map<string, number>();
  const count = (tree: BlenderShaderNodeTree | undefined) => {
    for (const node of tree?.nodes ?? []) {
      if (node.type === 'group' && typeof node.props.groupId === 'string')
        users.set(node.props.groupId, (users.get(node.props.groupId) ?? 0) + 1);
    }
  };
  for (const material of document.materials ?? []) count(material.nodeTree);
  for (const group of document.nodeGroups ?? []) count(group.tree);
  for (const world of document.worlds ?? []) count(world.nodeTree);
  for (const object of document.objects) count(object.light?.nodeTree);
  return users;
}

export function createEmptyNodeGroup(groups: BlenderNodeGroup[], name = 'Group'): BlenderNodeGroup {
  const group: BlenderNodeGroup = {
    id: newGroupId(),
    name: uniqueGroupName(groups, name),
    fakeUser: false,
    interface: {
      inputs: [{ name: 'Color', type: 'color', default: [0.8, 0.8, 0.8] }],
      outputs: [{ name: 'Color', type: 'color', default: [0.8, 0.8, 0.8] }],
    },
    tree: { nodes: [], links: [] },
  };
  const input = createShaderNode('groupInput', -320, 0, 'node:group-input');
  const output = createShaderNode('groupOutput', 320, 0, 'node:group-output');
  output.inputs = { Color: [0.8, 0.8, 0.8] };
  group.tree = {
    nodes: [input, output],
    links: [
      {
        id: 'link:group-passthrough',
        fromNode: input.id,
        fromSocket: 'Color',
        toNode: output.id,
        toSocket: 'Color',
      },
    ],
  };
  return group;
}

export function createGroupInstance(group: BlenderNodeGroup, x = 0, y = 0): BlenderShaderNode {
  const node = createShaderNode('group', x, y);
  node.name = group.name;
  node.props = { groupId: group.id };
  node.inputs = {};
  for (const socket of group.interface.inputs) {
    if (socket.type !== 'shader')
      node.inputs[socket.name] = structuredClone(socketDefault(socket.default, socket.type)) as
        | number
        | Vec3;
  }
  return node;
}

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

export function requireGroup(document: BlenderSceneDocument, groupId: string): BlenderNodeGroup {
  const group = (document.nodeGroups ?? []).find((g) => g.id === groupId);
  if (!group) throw new Error('Node group not found');
  return group;
}

export function requireEditable(group: BlenderNodeGroup): void {
  if (group.linked)
    throw new Error(
      `Group ${group.name} is linked from ${group.linked.source}; make it local first`,
    );
}

export function requireMaterial(
  document: BlenderSceneDocument,
  materialId: string,
): BlenderMaterial {
  const material = (document.materials ?? []).find((m) => m.id === materialId);
  if (!material) throw new Error('Material not found');
  return material;
}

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
