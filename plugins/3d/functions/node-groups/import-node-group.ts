import type { BlenderNodeGroup, BlenderSceneDocument } from '../scene-types';
import { newGroupId } from './new-group-id';
import type { NodeGroupAsset, NodeGroupOperatorOptions } from './node-group-operator-types';
import { normalizeNodeGroup } from './normalize-node-group';
import { normalizeNodeGroups } from './normalize-node-groups';
import { uniqueGroupName } from './unique-group-name';

export function importNodeGroup(
  document: BlenderSceneDocument,
  options: NodeGroupOperatorOptions,
): BlenderNodeGroup {
  const asset = options.asset as Partial<NodeGroupAsset> | null;
  if (!asset || asset.format !== 'dockflow-node-group' || asset.version !== 1 || !asset.group)
    throw new Error('Not a dockflow-node-group v1 asset');
  const groups = normalizeNodeGroups(document);
  const incoming = [asset.group, ...(Array.isArray(asset.dependencies) ? asset.dependencies : [])]
    .slice(0, 64)
    .map((raw) => normalizeNodeGroup(raw))
    .filter((g): g is BlenderNodeGroup => Boolean(g));
  if (!incoming.length) throw new Error('Asset contains no valid group');
  const idMap = new Map<string, string>();
  for (const group of incoming) idMap.set(group.id, newGroupId());
  const imported: BlenderNodeGroup[] = [];
  for (const group of incoming) {
    group.id = idMap.get(group.id) as string;
    group.name = uniqueGroupName([...groups, ...imported], group.name);
    for (const node of group.tree.nodes) {
      if (node.type === 'group' && idMap.has(String(node.props.groupId)))
        node.props.groupId = idMap.get(String(node.props.groupId)) as string;
    }
    if (options.importMode === 'link')
      group.linked = { source: (options.source ?? 'imported asset').slice(0, 500) };
    else delete group.linked;
    imported.push(group);
  }
  document.nodeGroups = [...groups, ...imported];
  normalizeNodeGroups(document);
  return (document.nodeGroups as BlenderNodeGroup[]).find(
    (g) => g.id === (imported[0] as BlenderNodeGroup).id,
  ) as BlenderNodeGroup;
}
