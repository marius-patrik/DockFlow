import { applyShaderNodeOperator } from '../apply-shader-node-operator';
import type {
  BlenderMaterial,
  BlenderNodeGroup,
  BlenderSceneDocument,
  BlenderShaderNodeTree,
} from '../scene-types';
import { createEmptyNodeGroup } from './create-empty-node-group';
import { createGroupFromSelection } from './create-group-from-selection';
import { ensureBoundaryNodes } from './ensure-boundary-nodes';
import { importNodeGroup } from './import-node-group';
import { interfaceEdit } from './interface-edit';
import { newGroupId } from './new-group-id';
import type { NodeGroupOperator, NodeGroupOperatorOptions } from './node-group-operator-types';
import { nodeGroupUsers } from './node-group-users';
import { normalizeNodeGroups } from './normalize-node-groups';
import { requireEditable } from './require-editable';
import { requireGroup } from './require-group';
import { requireMaterial } from './require-material';
import { ungroupInstance } from './ungroup-instance';
import { uniqueGroupName } from './unique-group-name';

/** Applies one node-group edit to the document in place. */
export function applyNodeGroupOperator(
  document: BlenderSceneDocument,
  operator: NodeGroupOperator,
  options: NodeGroupOperatorOptions = {},
): { group?: BlenderNodeGroup; groups: BlenderNodeGroup[] } {
  const groups = normalizeNodeGroups(document);
  switch (operator) {
    case 'createFromSelection': {
      if (!options.materialId) throw new Error('Material required');
      const group = createGroupFromSelection(
        document,
        options.materialId,
        options.nodeIds ?? [],
        options.name ?? 'Group',
      );
      return { group, groups: normalizeNodeGroups(document) };
    }
    case 'createEmpty': {
      const group = createEmptyNodeGroup(groups, options.name ?? 'Group');
      document.nodeGroups = [...groups, group];
      return { group, groups: document.nodeGroups };
    }
    case 'addInstance': {
      const group = requireGroup(document, options.groupId ?? '');
      if (!options.materialId) throw new Error('Material required');
      const material = requireMaterial(document, options.materialId);
      const holder = { nodeTree: material.nodeTree } as BlenderMaterial;
      applyShaderNodeOperator(
        holder,
        'add',
        {
          nodeType: 'group',
          groupId: group.id,
          ...(options.x !== undefined ? { x: options.x } : {}),
          ...(options.y !== undefined ? { y: options.y } : {}),
        },
        groups,
      );
      material.nodeTree = holder.nodeTree;
      material.useNodes = true;
      return { group, groups };
    }
    case 'ungroup': {
      if (!options.materialId || !options.nodeId) throw new Error('Material and node required');
      ungroupInstance(document, options.materialId, options.nodeId);
      return { groups: normalizeNodeGroups(document) };
    }
    case 'duplicate': {
      const group = requireGroup(document, options.groupId ?? '');
      const copy = structuredClone(group);
      copy.id = newGroupId();
      copy.name = uniqueGroupName(groups, group.name);
      delete copy.linked;
      document.nodeGroups = [...groups, copy];
      return { group: copy, groups: document.nodeGroups };
    }
    case 'makeSingleUser': {
      if (!options.materialId || !options.nodeId) throw new Error('Material and node required');
      const material = requireMaterial(document, options.materialId);
      const node = material.nodeTree?.nodes.find((n) => n.id === options.nodeId);
      if (!node || node.type !== 'group') throw new Error('Group instance not found');
      const group = requireGroup(document, String(node.props.groupId ?? ''));
      const copy = structuredClone(group);
      copy.id = newGroupId();
      copy.name = uniqueGroupName(groups, group.name);
      delete copy.linked;
      node.props.groupId = copy.id;
      node.name = copy.name;
      document.nodeGroups = [...groups, copy];
      return { group: copy, groups: document.nodeGroups };
    }
    case 'rename': {
      const group = requireGroup(document, options.groupId ?? '');
      requireEditable(group);
      const name = (options.name ?? '').trim().slice(0, 200);
      if (!name) throw new Error('Name required');
      group.name = uniqueGroupName(
        groups.filter((g) => g.id !== group.id),
        name,
      );
      return { group, groups };
    }
    case 'delete': {
      const group = requireGroup(document, options.groupId ?? '');
      const users = nodeGroupUsers(document).get(group.id) ?? 0;
      if (users > 0)
        throw new Error(
          `Group ${group.name} has ${users} user(s); ungroup or purge instances first`,
        );
      document.nodeGroups = groups.filter((g) => g.id !== group.id);
      return { groups: document.nodeGroups };
    }
    case 'purgeUnused': {
      const users = nodeGroupUsers(document);
      document.nodeGroups = groups.filter((g) => g.fakeUser || (users.get(g.id) ?? 0) > 0);
      return { groups: document.nodeGroups };
    }
    case 'toggleFakeUser': {
      const group = requireGroup(document, options.groupId ?? '');
      group.fakeUser = !group.fakeUser;
      return { group, groups };
    }
    case 'makeLocal': {
      const group = requireGroup(document, options.groupId ?? '');
      delete group.linked;
      return { group, groups };
    }
    case 'interface': {
      const group = requireGroup(document, options.groupId ?? '');
      interfaceEdit(document, group, options);
      return { group, groups: normalizeNodeGroups(document) };
    }
    case 'treeOperator': {
      const group = requireGroup(document, options.groupId ?? '');
      requireEditable(group);
      if (!options.treeOperator || options.treeOperator === 'reset')
        throw new Error('Tree operator required (reset is material-only)');
      const holder = { nodeTree: group.tree } as BlenderMaterial;
      applyShaderNodeOperator(
        holder,
        options.treeOperator,
        options.treeOptions ?? {},
        groups,
        group,
      );
      group.tree = ensureBoundaryNodes(holder.nodeTree as BlenderShaderNodeTree);
      return { group, groups: normalizeNodeGroups(document) };
    }
    case 'import': {
      const group = importNodeGroup(document, options);
      return { group, groups: document.nodeGroups as BlenderNodeGroup[] };
    }
    default:
      throw new Error(`Unknown node group operator ${operator}`);
  }
}
