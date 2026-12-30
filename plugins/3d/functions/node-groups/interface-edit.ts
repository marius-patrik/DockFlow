import type {
  BlenderNodeGroup,
  BlenderNodeGroupSocket,
  BlenderSceneDocument,
  Vec3,
} from '../scene-types';
import { forEachInstance } from './for-each-instance';
import type { NodeGroupOperatorOptions } from './node-group-operator-types';
import { normalizeGroupSocket } from './normalize-group-socket';
import { requireEditable } from './require-editable';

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
