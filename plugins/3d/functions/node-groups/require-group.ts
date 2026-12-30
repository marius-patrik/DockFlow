import type { BlenderNodeGroup, BlenderSceneDocument } from '../scene-types';

export function requireGroup(document: BlenderSceneDocument, groupId: string): BlenderNodeGroup {
  const group = (document.nodeGroups ?? []).find((g) => g.id === groupId);
  if (!group) throw new Error('Node group not found');
  return group;
}
