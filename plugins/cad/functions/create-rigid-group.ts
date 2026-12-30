import type { CadDesign, CadRigidGroup } from '../cad-types';
import { cleanName } from './bodies-clean-name';
import { requireComponent } from './bodies-require-component';
import { normalizeRigidGroups } from './normalize-rigid-groups';

export function createRigidGroup(
  design: CadDesign,
  group: CadRigidGroup,
): { document: CadDesign; group: CadRigidGroup } {
  const groups = normalizeRigidGroups(design);
  if (groups.some((entry) => entry.id === group.id))
    throw new Error(`duplicate CAD rigid group ${group.id}`);
  const instanceIds = [...new Set(group.instanceIds)];
  if (instanceIds.length < 2) throw new Error('rigid group needs at least two components');
  for (const id of instanceIds) requireComponent(design, id);
  const next = { id: group.id, name: cleanName(group.name, 'Rigid group'), instanceIds };
  return { document: { ...design, rigidGroups: [...groups, next] }, group: next };
}
