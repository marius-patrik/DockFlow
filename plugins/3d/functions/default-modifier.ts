import type { BlenderModifier } from './scene-types';

export const defaultModifier = (type: BlenderModifier['type'], id: string): BlenderModifier => {
  const base = {
    id,
    name: type.replace(/^./, (c) => c.toUpperCase()),
    showViewport: true,
    showRender: true,
  };
  switch (type) {
    case 'array':
      return { ...base, type, count: 3, offset: [1.2, 0, 0] };
    case 'mirror':
      return { ...base, type, axes: [true, false, false], mergeDistance: 0.001 };
    case 'subdivision':
      return { ...base, type, levels: 1, subdivisionType: 'catmullClark' };
    case 'solidify':
      return { ...base, type, thickness: 0.05, offset: 0 };
    case 'simpleDeform':
      return { ...base, type, mode: 'twist', axis: 2, angle: Math.PI / 2, factor: 0.5 };
    case 'lattice':
      return { ...base, type, latticeId: null, strength: 1 };
    case 'triangulate':
      return { ...base, type };
    case 'smooth':
      return { ...base, type, factor: 0.5, iterations: 1 };
    case 'geometryNodes':
      return { ...base, name: 'Geometry Nodes', type, groupId: null, inputs: {} };
  }
};
