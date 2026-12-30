import type { BlenderSceneDocument, BlenderShaderNodeTree } from '../scene-types';

/** Instance counts per group id across material, group, world and light trees. */
export function nodeGroupUsers(document: BlenderSceneDocument): Map<string, number> {
  const users = new Map<string, number>();
  const count = (tree: BlenderShaderNodeTree | undefined) => {
    for (const node of tree?.nodes ?? []) {
      if (node.type === 'group' && typeof node.props.groupId === 'string')
        users.set(node.props.groupId, (users.get(node.props.groupId) ?? 0) + 1);
    }
  };
  for (const material of document.materials ?? []) count(material.nodeTree);
  for (const group of document.nodeGroups ?? []) count(group.tree);
  for (const world of document.worlds ?? []) count(world.nodeTree);
  for (const object of document.objects) count(object.light?.nodeTree);
  return users;
}
