import { createShaderNode } from '../create-shader-node';
import type { BlenderNodeGroup } from '../scene-types';
import { newGroupId } from './new-group-id';
import { uniqueGroupName } from './unique-group-name';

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
