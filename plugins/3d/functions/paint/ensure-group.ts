import type { BlenderPaintData } from '../scene-types';

export function ensureGroup(data: BlenderPaintData, name: string, vertexCount: number) {
  let group = data.vertexGroups.find((g) => g.name === name);
  if (!group) {
    group = { name, weights: Array.from({ length: vertexCount }, () => 0) };
    data.vertexGroups.push(group);
  }
  data.activeGroup = group.name;
  return group;
}
