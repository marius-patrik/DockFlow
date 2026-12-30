import type { BlenderNodeGroup, BlenderSceneDocument } from '../scene-types';
import type { NodeGroupAsset } from './node-group-operator-types';
import { normalizeNodeGroups } from './normalize-node-groups';
import { requireGroup } from './require-group';

export function exportNodeGroup(document: BlenderSceneDocument, groupId: string): NodeGroupAsset {
  const groups = normalizeNodeGroups(document);
  const group = requireGroup(document, groupId);
  const dependencies: BlenderNodeGroup[] = [];
  const seen = new Set([group.id]);
  const queue = [group];
  while (queue.length) {
    const current = queue.pop() as BlenderNodeGroup;
    for (const node of current.tree.nodes) {
      if (node.type !== 'group') continue;
      const dep = groups.find((g) => g.id === node.props.groupId);
      if (dep && !seen.has(dep.id)) {
        seen.add(dep.id);
        dependencies.push(structuredClone(dep));
        queue.push(dep);
      }
    }
  }
  return {
    format: 'dockflow-node-group',
    version: 1,
    group: structuredClone(group),
    dependencies,
  };
}
