import type { BlenderMesh, BlenderPaintData } from '../scene-types';
import { clonePaintMesh } from './clone-paint-mesh';
import type { VertexGroupOperator } from './paint-statistics-types';

/** Vertex-group lifecycle. Names stay unique with Blender-style
 * .001 suffixing on add/duplicate collisions. */
export function applyVertexGroupOperator(
  mesh: BlenderMesh,
  operator: VertexGroupOperator,
  options: { name?: string | undefined; newName?: string | undefined } = {},
): BlenderMesh {
  const result = clonePaintMesh(mesh);
  const data = result.paint as BlenderPaintData;
  const uniqueName = (base: string) => {
    const trimmed = (base || 'Group').slice(0, 100);
    if (!data.vertexGroups.some((g) => g.name === trimmed)) return trimmed;
    for (let suffix = 1; suffix < 1000; suffix++) {
      const candidate = `${trimmed}.${String(suffix).padStart(3, '0')}`;
      if (!data.vertexGroups.some((g) => g.name === candidate)) return candidate;
    }
    return trimmed;
  };
  const name = options.name ?? data.activeGroup;
  const group = data.vertexGroups.find((g) => g.name === name);
  switch (operator) {
    case 'add': {
      const created = {
        name: uniqueName(options.name ?? 'Group'),
        weights: result.vertices.map(() => 0),
      };
      data.vertexGroups.push(created);
      data.activeGroup = created.name;
      break;
    }
    case 'remove':
      if (group) {
        data.vertexGroups = data.vertexGroups.filter((g) => g !== group);
        if (data.activeGroup === group.name) {
          const nextActive = data.vertexGroups[0]?.name;
          if (nextActive) data.activeGroup = nextActive;
          else delete data.activeGroup;
        }
      }
      break;
    case 'rename':
      if (group && options.newName) {
        const renamed = uniqueName(options.newName);
        if (data.activeGroup === group.name) data.activeGroup = renamed;
        group.name = renamed;
      }
      break;
    case 'duplicate':
      if (group) {
        const copy = {
          name: uniqueName(`${group.name} copy`),
          weights: [...group.weights],
          ...(group.locked ? { locked: true } : {}),
        };
        data.vertexGroups.push(copy);
        data.activeGroup = copy.name;
      }
      break;
    case 'setActive':
      if (group) data.activeGroup = group.name;
      break;
    case 'lock':
      if (group) group.locked = true;
      break;
    case 'unlock':
      if (group) delete group.locked;
      break;
  }
  return result;
}
