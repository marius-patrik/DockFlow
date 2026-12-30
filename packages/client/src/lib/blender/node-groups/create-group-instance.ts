import { createShaderNode } from '../create-shader-node';
import type { BlenderNodeGroup, BlenderShaderNode, Vec3 } from '../scene-types';
import { socketDefault } from './socket-default';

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
