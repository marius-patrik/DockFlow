import { normalizeShaderTree } from '../normalize-shader-tree';
import type { BlenderNodeGroup } from '../scene-types';
import { ensureBoundaryNodes } from './ensure-boundary-nodes';
import { normalizeSocketList } from './normalize-socket-list';

export function normalizeNodeGroup(
  value: unknown,
  groups: BlenderNodeGroup[] = [],
): BlenderNodeGroup | null {
  const raw = (value ?? {}) as Partial<BlenderNodeGroup>;
  if (typeof raw.id !== 'string' || !raw.id) return null;
  const group: BlenderNodeGroup = {
    id: raw.id.slice(0, 100),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 200) : 'Group',
    ...(typeof raw.description === 'string' && raw.description
      ? { description: raw.description.slice(0, 1000) }
      : {}),
    fakeUser: raw.fakeUser === true,
    ...(raw.linked && typeof raw.linked.source === 'string' && raw.linked.source
      ? { linked: { source: raw.linked.source.slice(0, 500) } }
      : {}),
    interface: {
      inputs: normalizeSocketList(raw.interface?.inputs),
      outputs: normalizeSocketList(raw.interface?.outputs),
    },
    tree: { nodes: [], links: [] },
  };
  group.tree = ensureBoundaryNodes(normalizeShaderTree(raw.tree, groups, group));
  return group;
}
