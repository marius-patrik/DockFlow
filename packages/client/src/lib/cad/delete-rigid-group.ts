import type { CadDesign } from '../cad-types';
import { normalizeRigidGroups } from './normalize-rigid-groups';

export function deleteRigidGroup(design: CadDesign, groupId: string): CadDesign {
  if (!normalizeRigidGroups(design).some((group) => group.id === groupId))
    throw new Error(`unknown CAD rigid group ${groupId}`);
  return {
    ...design,
    rigidGroups: normalizeRigidGroups(design).filter((group) => group.id !== groupId),
  };
}
