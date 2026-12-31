import type { BlenderGeometryNode, BlenderGeometryNodeGroup } from '../scene-types';
import { nextId } from './next-id';

export function defaultGeometryNodeGroup(name = 'Geometry Nodes'): BlenderGeometryNodeGroup {
  const input: BlenderGeometryNode = {
    id: 'group-input',
    type: 'groupInput',
    name: 'Group Input',
    x: 0,
    y: 0,
    inputs: {},
    props: {},
  };
  const output: BlenderGeometryNode = {
    id: 'group-output',
    type: 'groupOutput',
    name: 'Group Output',
    x: 320,
    y: 0,
    inputs: {},
    props: {},
  };
  return {
    id: nextId('geo-group'),
    name,
    fakeUser: false,
    interface: {
      inputs: [{ name: 'Geometry', type: 'geometry' }],
      outputs: [{ name: 'Geometry', type: 'geometry' }],
    },
    nodes: [input, output],
    links: [
      {
        id: nextId('link'),
        fromNode: input.id,
        fromSocket: 'Geometry',
        toNode: output.id,
        toSocket: 'Geometry',
      },
    ],
  };
}
