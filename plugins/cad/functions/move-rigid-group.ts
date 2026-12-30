import type { CadDesign, CadTransform } from '../cad-types';
import { requireComponent } from './bodies-require-component';
import { matrixToTransform } from './matrix-to-transform';
import { multiplyMatrix } from './multiply-matrix';
import { normalizeRigidGroups } from './normalize-rigid-groups';
import { transformMatrix } from './transform-matrix';

/**
 * Move a rigid group: one delta transform applies to every member,
 * preserving relative placement. A grounded member blocks the move.
 */
export function moveRigidGroup(
  design: CadDesign,
  groupId: string,
  delta: CadTransform,
): { document: CadDesign; warnings: string[] } {
  const group = normalizeRigidGroups(design).find((entry) => entry.id === groupId);
  if (!group) throw new Error(`unknown CAD rigid group ${groupId}`);
  const members = group.instanceIds.map((id) => requireComponent(design, id));
  const grounded = members.filter((entry) => entry.grounded);
  if (grounded.length)
    throw new Error(
      `rigid group ${group.name} cannot move: ${grounded.map((entry) => entry.name).join(', ')} grounded`,
    );
  const warnings = (design.joints ?? [])
    .filter(
      (joint) =>
        !joint.suppressed &&
        group.instanceIds.includes(joint.childInstanceId) &&
        !group.instanceIds.includes(joint.parentInstanceId),
    )
    .map((joint) => `joint ${joint.name} drives a rigid-group member from outside the group`);
  const deltaMatrix = transformMatrix(delta);
  const moved = new Map(
    members.map((entry) => [
      entry.id,
      matrixToTransform(multiplyMatrix(deltaMatrix, transformMatrix(entry.transform))),
    ]),
  );
  return {
    document: {
      ...design,
      components: (design.components ?? []).map((entry) =>
        moved.has(entry.id) ? { ...entry, transform: moved.get(entry.id) as CadTransform } : entry,
      ),
    },
    warnings,
  };
}
