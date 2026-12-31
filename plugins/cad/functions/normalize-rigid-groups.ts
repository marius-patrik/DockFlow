import { cleanName } from './bodies-clean-name';
import type { CadDesign, CadRigidGroup } from './cad-types';

export function normalizeRigidGroups(design: CadDesign): CadRigidGroup[] {
  const seen = new Set<string>();
  const out: CadRigidGroup[] = [];
  for (const group of design.rigidGroups ?? []) {
    if (!group?.id || seen.has(group.id)) continue;
    seen.add(group.id);
    out.push({
      id: group.id,
      name: cleanName(group.name ?? '', 'Rigid group'),
      instanceIds: [...new Set(group.instanceIds ?? [])],
    });
  }
  return out;
}
