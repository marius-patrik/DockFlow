import { normalizeShaderTree } from '../normalize-shader-tree';
import type { BlenderNodeGroup, BlenderSceneDocument } from '../scene-types';
import { ensureBoundaryNodes } from './ensure-boundary-nodes';
import { normalizeNodeGroup } from './normalize-node-group';

/** Junk-tolerant document normalisation: unique ids, group trees
 * normalised against the full set so nested instances keep links.
 * Two passes: interfaces first, then trees. */
export function normalizeNodeGroups(document: BlenderSceneDocument): BlenderNodeGroup[] {
  const seen = new Set<string>();
  const groups: BlenderNodeGroup[] = [];
  for (const raw of (document.nodeGroups ?? []).slice(0, 256)) {
    const group = normalizeNodeGroup(raw);
    if (!group || seen.has(group.id)) continue;
    seen.add(group.id);
    groups.push(group);
  }
  for (const group of groups) {
    group.tree = ensureBoundaryNodes(normalizeShaderTree(group.tree, groups, group));
  }
  document.nodeGroups = groups;
  return groups;
}
