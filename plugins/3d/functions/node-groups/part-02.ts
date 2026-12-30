/** Part 2 of 2 — split from ../node-groups.ts; entry re-exports all parts. */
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
  applyShaderNodeOperator,
  normalizeShaderTree,
  type ShaderNodeOperator,
  type ShaderNodeOperatorOptions,
} from '../shader-nodes';
import {
  createEmptyNodeGroup,
  createGroupFromSelection,
  ensureBoundaryNodes,
  newGroupId,
  nodeGroupUsers,
  normalizeGroupSocket,
  normalizeNodeGroup,
  normalizeNodeGroups,
  requireEditable,
  requireGroup,
  requireMaterial,
  uniqueGroupName,
} from './part-01';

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
  groupId?: string | undefined;
  materialId?: string | undefined;
  nodeId?: string | undefined;
  nodeIds?: string[] | undefined;
  name?: string | undefined;
  x?: number | undefined;
  y?: number | undefined;
  // interface edits
  side?: 'inputs' | 'outputs' | undefined;
  action?: 'add' | 'remove' | 'rename' | 'move' | 'update' | undefined;
  socket?: string | undefined;
  socketType?: BlenderSocketType | undefined;
  newName?: string | undefined;
  direction?: -1 | 1 | undefined;
  defaultValue?: BlenderSocketValue | undefined;
  tooltip?: string | undefined;
  panel?: string | undefined;
  min?: number | undefined;
  max?: number | undefined;
  // tree edits
  treeOperator?: ShaderNodeOperator | undefined;
  treeOptions?: ShaderNodeOperatorOptions | undefined;
  // import
  asset?: unknown | undefined;
  importMode?: 'append' | 'link' | undefined;
  source?: string | undefined;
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

export function importNodeGroup(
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

export function interfaceEdit(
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

export function forEachInstance(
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
