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
} from './scene-types';
import {
  applyShaderNodeOperator,
  createShaderNode,
  normalizeShaderTree,
  type ShaderNodeOperator,
  type ShaderNodeOperatorOptions,
  shaderNodeDefFor,
  socketsCompatible,
} from './shader-nodes';

/** Shader node groups (slice 25, §8): reusable group data-blocks
 * with a typed interface, instantiated by `group` nodes in material
 * or group trees. Evaluation flattens instances recursively
 * (expandShaderTree) so the slice-22 evaluator, viewport, glTF and
 * baking consume group results unchanged. */

const SOCKET_TYPES: BlenderSocketType[] = ['shader', 'color', 'float', 'vector'];
export const MAX_GROUP_DEPTH = 16;

let groupCounter = 0;
function newGroupId(): string {
  groupCounter += 1;
  return `group:${Date.now().toString(36)}:${groupCounter}`;
}

const clampNum = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;

function socketDefault(value: unknown, type: BlenderSocketType): BlenderSocketValue | undefined {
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

function normalizeSocketList(value: unknown): BlenderNodeGroupSocket[] {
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
function ensureBoundaryNodes(tree: BlenderShaderNodeTree): BlenderShaderNodeTree {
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

function requireGroup(document: BlenderSceneDocument, groupId: string): BlenderNodeGroup {
  const group = (document.nodeGroups ?? []).find((g) => g.id === groupId);
  if (!group) throw new Error('Node group not found');
  return group;
}

function requireEditable(group: BlenderNodeGroup): void {
  if (group.linked)
    throw new Error(
      `Group ${group.name} is linked from ${group.linked.source}; make it local first`,
    );
}

function requireMaterial(document: BlenderSceneDocument, materialId: string): BlenderMaterial {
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

export type NodeGroupOperator =
  | 'createFromSelection'
  | 'createEmpty'
  | 'addInstance'
  | 'ungroup'
  | 'duplicate'
  | 'makeSingleUser'
  | 'rename'
  | 'delete'
  | 'purgeUnused'
  | 'toggleFakeUser'
  | 'makeLocal'
  | 'interface'
  | 'treeOperator'
  | 'import';

export interface NodeGroupOperatorOptions {
  groupId?: string;
  materialId?: string;
  nodeId?: string;
  nodeIds?: string[];
  name?: string;
  x?: number;
  y?: number;
  // interface edits
  side?: 'inputs' | 'outputs';
  action?: 'add' | 'remove' | 'rename' | 'move' | 'update';
  socket?: string;
  socketType?: BlenderSocketType;
  newName?: string;
  direction?: -1 | 1;
  defaultValue?: BlenderSocketValue;
  tooltip?: string;
  panel?: string;
  min?: number;
  max?: number;
  // tree edits
  treeOperator?: ShaderNodeOperator;
  treeOptions?: ShaderNodeOperatorOptions;
  // import
  asset?: unknown;
  importMode?: 'append' | 'link';
  source?: string;
}

export interface NodeGroupAsset {
  format: 'dockflow-node-group';
  version: 1;
  group: BlenderNodeGroup;
  dependencies: BlenderNodeGroup[];
}

export function exportNodeGroup(document: BlenderSceneDocument, groupId: string): NodeGroupAsset {
  const groups = normalizeNodeGroups(document);
  const group = requireGroup(document, groupId);
  const dependencies: BlenderNodeGroup[] = [];
  const seen = new Set([group.id]);
  const queue = [group];
  while (queue.length) {
    const current = queue.pop() as BlenderNodeGroup;
    for (const node of current.tree.nodes) {
      if (node.type !== 'group') continue;
      const dep = groups.find((g) => g.id === node.props.groupId);
      if (dep && !seen.has(dep.id)) {
        seen.add(dep.id);
        dependencies.push(structuredClone(dep));
        queue.push(dep);
      }
    }
  }
  return {
    format: 'dockflow-node-group',
    version: 1,
    group: structuredClone(group),
    dependencies,
  };
}

function importNodeGroup(
  document: BlenderSceneDocument,
  options: NodeGroupOperatorOptions,
): BlenderNodeGroup {
  const asset = options.asset as Partial<NodeGroupAsset> | null;
  if (!asset || asset.format !== 'dockflow-node-group' || asset.version !== 1 || !asset.group)
    throw new Error('Not a dockflow-node-group v1 asset');
  const groups = normalizeNodeGroups(document);
  const incoming = [asset.group, ...(Array.isArray(asset.dependencies) ? asset.dependencies : [])]
    .slice(0, 64)
    .map((raw) => normalizeNodeGroup(raw))
    .filter((g): g is BlenderNodeGroup => Boolean(g));
  if (!incoming.length) throw new Error('Asset contains no valid group');
  const idMap = new Map<string, string>();
  for (const group of incoming) idMap.set(group.id, newGroupId());
  const imported: BlenderNodeGroup[] = [];
  for (const group of incoming) {
    group.id = idMap.get(group.id) as string;
    group.name = uniqueGroupName([...groups, ...imported], group.name);
    for (const node of group.tree.nodes) {
      if (node.type === 'group' && idMap.has(String(node.props.groupId)))
        node.props.groupId = idMap.get(String(node.props.groupId)) as string;
    }
    if (options.importMode === 'link')
      group.linked = { source: (options.source ?? 'imported asset').slice(0, 500) };
    else delete group.linked;
    imported.push(group);
  }
  document.nodeGroups = [...groups, ...imported];
  normalizeNodeGroups(document);
  return (document.nodeGroups as BlenderNodeGroup[]).find(
    (g) => g.id === (imported[0] as BlenderNodeGroup).id,
  ) as BlenderNodeGroup;
}

function interfaceEdit(
  document: BlenderSceneDocument,
  group: BlenderNodeGroup,
  options: NodeGroupOperatorOptions,
): void {
  requireEditable(group);
  const side = options.side ?? 'inputs';
  const list = group.interface[side];
  const action = options.action ?? 'add';
  if (action === 'add') {
    const type = options.socketType ?? 'float';
    const base = (options.name ?? options.socket ?? 'Socket').trim() || 'Socket';
    const names = new Set(list.map((s) => s.name));
    let name = base.slice(0, 100);
    for (let i = 1; names.has(name); i++) name = `${base}.${i}`;
    const socket = normalizeGroupSocket({
      name,
      type,
      default: options.defaultValue,
      tooltip: options.tooltip,
      panel: options.panel,
      min: options.min,
      max: options.max,
    }) as BlenderNodeGroupSocket;
    list.push(socket);
    if (side === 'outputs') {
      const outputNode = group.tree.nodes.find((n) => n.type === 'groupOutput');
      if (outputNode && type !== 'shader')
        outputNode.inputs[name] = structuredClone(socket.default ?? 0) as number | Vec3;
    }
    return;
  }
  const index = list.findIndex((s) => s.name === options.socket);
  if (index < 0) throw new Error('Interface socket not found');
  const socket = list[index] as BlenderNodeGroupSocket;
  if (action === 'remove') {
    list.splice(index, 1);
    const boundaryType = side === 'inputs' ? 'groupInput' : 'groupOutput';
    const boundary = group.tree.nodes.find((n) => n.type === boundaryType);
    if (boundary) {
      group.tree.links = group.tree.links.filter(
        (l) =>
          !(side === 'inputs' && l.fromNode === boundary.id && l.fromSocket === socket.name) &&
          !(side === 'outputs' && l.toNode === boundary.id && l.toSocket === socket.name),
      );
      delete boundary.inputs[socket.name];
    }
    forEachInstance(document, group.id, (node, tree) => {
      delete node.inputs[socket.name];
      tree.links = tree.links.filter(
        (l) =>
          !(side === 'inputs' && l.toNode === node.id && l.toSocket === socket.name) &&
          !(side === 'outputs' && l.fromNode === node.id && l.fromSocket === socket.name),
      );
    });
    return;
  }
  if (action === 'move') {
    const target = index + (options.direction ?? 1);
    if (target < 0 || target >= list.length) return;
    const [moved] = list.splice(index, 1);
    list.splice(target, 0, moved as BlenderNodeGroupSocket);
    return;
  }
  if (action === 'rename') {
    const newName = (options.newName ?? '').trim().slice(0, 100);
    if (!newName) throw new Error('Socket name required');
    if (list.some((s) => s.name === newName && s !== socket))
      throw new Error(`Socket ${newName} already exists`);
    const oldName = socket.name;
    socket.name = newName;
    const boundaryType = side === 'inputs' ? 'groupInput' : 'groupOutput';
    const boundary = group.tree.nodes.find((n) => n.type === boundaryType);
    if (boundary) {
      for (const link of group.tree.links) {
        if (side === 'inputs' && link.fromNode === boundary.id && link.fromSocket === oldName)
          link.fromSocket = newName;
        if (side === 'outputs' && link.toNode === boundary.id && link.toSocket === oldName)
          link.toSocket = newName;
      }
      if (boundary.inputs[oldName] !== undefined) {
        boundary.inputs[newName] = boundary.inputs[oldName] as number | Vec3;
        delete boundary.inputs[oldName];
      }
    }
    forEachInstance(document, group.id, (node, tree) => {
      if (node.inputs[oldName] !== undefined) {
        node.inputs[newName] = node.inputs[oldName] as number | Vec3;
        delete node.inputs[oldName];
      }
      for (const link of tree.links) {
        if (side === 'inputs' && link.toNode === node.id && link.toSocket === oldName)
          link.toSocket = newName;
        if (side === 'outputs' && link.fromNode === node.id && link.fromSocket === oldName)
          link.fromSocket = newName;
      }
    });
    return;
  }
  // update
  const updated = normalizeGroupSocket({
    ...socket,
    ...(options.defaultValue !== undefined ? { default: options.defaultValue } : {}),
    ...(options.tooltip !== undefined ? { tooltip: options.tooltip } : {}),
    ...(options.panel !== undefined ? { panel: options.panel } : {}),
    ...(options.min !== undefined ? { min: options.min } : {}),
    ...(options.max !== undefined ? { max: options.max } : {}),
  }) as BlenderNodeGroupSocket;
  list[index] = updated;
}

function forEachInstance(
  document: BlenderSceneDocument,
  groupId: string,
  visit: (node: BlenderShaderNode, tree: BlenderShaderNodeTree) => void,
): void {
  const trees: Array<BlenderShaderNodeTree | undefined> = [
    ...(document.materials ?? []).map((m) => m.nodeTree),
    ...(document.nodeGroups ?? []).map((g) => g.tree),
  ];
  for (const tree of trees) {
    if (!tree) continue;
    for (const node of tree.nodes)
      if (node.type === 'group' && node.props.groupId === groupId) visit(node, tree);
  }
}

/** Applies one node-group edit to the document in place. */
export function applyNodeGroupOperator(
  document: BlenderSceneDocument,
  operator: NodeGroupOperator,
  options: NodeGroupOperatorOptions = {},
): { group?: BlenderNodeGroup; groups: BlenderNodeGroup[] } {
  const groups = normalizeNodeGroups(document);
  switch (operator) {
    case 'createFromSelection': {
      if (!options.materialId) throw new Error('Material required');
      const group = createGroupFromSelection(
        document,
        options.materialId,
        options.nodeIds ?? [],
        options.name ?? 'Group',
      );
      return { group, groups: normalizeNodeGroups(document) };
    }
    case 'createEmpty': {
      const group = createEmptyNodeGroup(groups, options.name ?? 'Group');
      document.nodeGroups = [...groups, group];
      return { group, groups: document.nodeGroups };
    }
    case 'addInstance': {
      const group = requireGroup(document, options.groupId ?? '');
      if (!options.materialId) throw new Error('Material required');
      const material = requireMaterial(document, options.materialId);
      const holder = { nodeTree: material.nodeTree } as BlenderMaterial;
      applyShaderNodeOperator(
        holder,
        'add',
        {
          nodeType: 'group',
          groupId: group.id,
          ...(options.x !== undefined ? { x: options.x } : {}),
          ...(options.y !== undefined ? { y: options.y } : {}),
        },
        groups,
      );
      material.nodeTree = holder.nodeTree;
      material.useNodes = true;
      return { group, groups };
    }
    case 'ungroup': {
      if (!options.materialId || !options.nodeId) throw new Error('Material and node required');
      ungroupInstance(document, options.materialId, options.nodeId);
      return { groups: normalizeNodeGroups(document) };
    }
    case 'duplicate': {
      const group = requireGroup(document, options.groupId ?? '');
      const copy = structuredClone(group);
      copy.id = newGroupId();
      copy.name = uniqueGroupName(groups, group.name);
      delete copy.linked;
      document.nodeGroups = [...groups, copy];
      return { group: copy, groups: document.nodeGroups };
    }
    case 'makeSingleUser': {
      if (!options.materialId || !options.nodeId) throw new Error('Material and node required');
      const material = requireMaterial(document, options.materialId);
      const node = material.nodeTree?.nodes.find((n) => n.id === options.nodeId);
      if (!node || node.type !== 'group') throw new Error('Group instance not found');
      const group = requireGroup(document, String(node.props.groupId ?? ''));
      const copy = structuredClone(group);
      copy.id = newGroupId();
      copy.name = uniqueGroupName(groups, group.name);
      delete copy.linked;
      node.props.groupId = copy.id;
      node.name = copy.name;
      document.nodeGroups = [...groups, copy];
      return { group: copy, groups: document.nodeGroups };
    }
    case 'rename': {
      const group = requireGroup(document, options.groupId ?? '');
      requireEditable(group);
      const name = (options.name ?? '').trim().slice(0, 200);
      if (!name) throw new Error('Name required');
      group.name = uniqueGroupName(
        groups.filter((g) => g.id !== group.id),
        name,
      );
      return { group, groups };
    }
    case 'delete': {
      const group = requireGroup(document, options.groupId ?? '');
      const users = nodeGroupUsers(document).get(group.id) ?? 0;
      if (users > 0)
        throw new Error(
          `Group ${group.name} has ${users} user(s); ungroup or purge instances first`,
        );
      document.nodeGroups = groups.filter((g) => g.id !== group.id);
      return { groups: document.nodeGroups };
    }
    case 'purgeUnused': {
      const users = nodeGroupUsers(document);
      document.nodeGroups = groups.filter((g) => g.fakeUser || (users.get(g.id) ?? 0) > 0);
      return { groups: document.nodeGroups };
    }
    case 'toggleFakeUser': {
      const group = requireGroup(document, options.groupId ?? '');
      group.fakeUser = !group.fakeUser;
      return { group, groups };
    }
    case 'makeLocal': {
      const group = requireGroup(document, options.groupId ?? '');
      delete group.linked;
      return { group, groups };
    }
    case 'interface': {
      const group = requireGroup(document, options.groupId ?? '');
      interfaceEdit(document, group, options);
      return { group, groups: normalizeNodeGroups(document) };
    }
    case 'treeOperator': {
      const group = requireGroup(document, options.groupId ?? '');
      requireEditable(group);
      if (!options.treeOperator || options.treeOperator === 'reset')
        throw new Error('Tree operator required (reset is material-only)');
      const holder = { nodeTree: group.tree } as BlenderMaterial;
      applyShaderNodeOperator(
        holder,
        options.treeOperator,
        options.treeOptions ?? {},
        groups,
        group,
      );
      group.tree = ensureBoundaryNodes(holder.nodeTree as BlenderShaderNodeTree);
      return { group, groups: normalizeNodeGroups(document) };
    }
    case 'import': {
      const group = importNodeGroup(document, options);
      return { group, groups: document.nodeGroups as BlenderNodeGroup[] };
    }
    default:
      throw new Error(`Unknown node group operator ${operator}`);
  }
}
