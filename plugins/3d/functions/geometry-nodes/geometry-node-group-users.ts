import type { BlenderSceneDocument } from '../scene-types';

export function geometryNodeGroupUsers(document: BlenderSceneDocument, groupId: string): number {
  return document.objects.reduce(
    (count, o) =>
      count +
      (o.modifiers?.filter((m) => m.type === 'geometryNodes' && m.groupId === groupId).length ?? 0),
    0,
  );
}
