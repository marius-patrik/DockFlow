import type { BlenderGeometryNodeGroup, BlenderSceneDocument } from '../scene-types';
import { applyTreeOperator } from './apply-tree-operator';
import { defaultGeometryNodeGroup } from './default-geometry-node-group';
import type { GeometryNodeOperator, GeometryNodeOperatorOptions } from './geometry-evaluation';
import { nextId } from './next-id';
import { normalizeGeometryNodeGroups } from './normalize-geometry-node-groups';

export function applyGeometryNodeOperator(
  document: BlenderSceneDocument,
  operator: GeometryNodeOperator,
  options: GeometryNodeOperatorOptions = {},
): { group: BlenderGeometryNodeGroup | null } {
  normalizeGeometryNodeGroups(document);
  const groups = document.geometryNodeGroups as BlenderGeometryNodeGroup[];
  const uniqueName = (base: string) => {
    let name = base;
    let i = 1;
    while (groups.some((g) => g.name === name)) name = `${base}.${String(i++).padStart(3, '0')}`;
    return name;
  };
  const requireGroup = (): BlenderGeometryNodeGroup => {
    const group = groups.find((g) => g.id === options.groupId) ?? groups[0];
    if (!group) throw new Error('Geometry node group not found');
    return group;
  };

  switch (operator) {
    case 'create': {
      const group = defaultGeometryNodeGroup(uniqueName(options.name?.trim() || 'Geometry Nodes'));
      groups.push(group);
      return { group };
    }
    case 'duplicate': {
      const source = requireGroup();
      const copy: BlenderGeometryNodeGroup = JSON.parse(
        JSON.stringify(source),
      ) as BlenderGeometryNodeGroup;
      copy.id = nextId('geo-group');
      copy.name = uniqueName(`${source.name} Copy`);
      groups.push(copy);
      return { group: copy };
    }
    case 'rename': {
      const group = requireGroup();
      if (options.name?.trim()) group.name = uniqueName(options.name.trim());
      return { group };
    }
    case 'delete': {
      const group = requireGroup();
      const inUse = document.objects.some((o) =>
        o.modifiers?.some((m) => m.type === 'geometryNodes' && m.groupId === group.id),
      );
      if (inUse) throw new Error('Geometry node group is used by a modifier');
      document.geometryNodeGroups = groups.filter((g) => g.id !== group.id);
      return { group: null };
    }
    case 'toggleFakeUser': {
      const group = requireGroup();
      group.fakeUser = !group.fakeUser;
      return { group };
    }
    case 'purgeUnused': {
      const used = new Set(
        document.objects.flatMap((o) =>
          (o.modifiers ?? []).flatMap((m) =>
            m.type === 'geometryNodes' && m.groupId ? [m.groupId] : [],
          ),
        ),
      );
      document.geometryNodeGroups = groups.filter((g) => g.fakeUser || used.has(g.id));
      return { group: document.geometryNodeGroups[0] ?? null };
    }
    case 'addInterfaceSocket': {
      const group = requireGroup();
      const direction = options.direction ?? 'inputs';
      const name = options.name?.trim() || 'Value';
      if (group.interface[direction].some((s) => s.name === name))
        throw new Error(`Socket "${name}" already exists`);
      group.interface[direction].push({
        name,
        type: options.socketType ?? 'float',
        ...(options.value !== undefined ? { default: options.value } : {}),
      });
      return { group };
    }
    case 'removeInterfaceSocket': {
      const group = requireGroup();
      const direction = options.direction ?? 'inputs';
      group.interface[direction] = group.interface[direction].filter(
        (s) => s.name !== options.name,
      );
      return { group };
    }
    case 'renameInterfaceSocket': {
      const group = requireGroup();
      const direction = options.direction ?? 'inputs';
      const socket = group.interface[direction].find((s) => s.name === options.socket);
      if (!socket || !options.name?.trim()) throw new Error('Interface socket not found');
      socket.name = options.name.trim();
      return { group };
    }
    default: {
      const group = requireGroup();
      applyTreeOperator(group, operator, options);
      return { group };
    }
  }
}
