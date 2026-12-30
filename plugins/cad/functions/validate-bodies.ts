import type { CadDesign } from '../cad-types';
import { ROOT_COMPONENT_ID } from './bodies';
import { findMaterial } from './find-material';
import { isRootComponent } from './is-root-component';
import { normalizeBodies } from './normalize-bodies';
import { normalizeRigidGroups } from './normalize-rigid-groups';

/** Structural diagnostics across bodies/groups/active/origins. */
export function validateBodies(design: CadDesign): string[] {
  const diagnostics: string[] = [];
  const bodies = normalizeBodies(design);
  const componentIds = new Set((design.components ?? []).map((entry) => entry.id));
  const featureIds = new Set(design.features.map((feature) => feature.id));
  const names = new Map<string, string>();
  for (const body of bodies) {
    const scope = isRootComponent(body.componentId) ? ROOT_COMPONENT_ID : body.componentId;
    const key = `${scope}:${body.name.toLowerCase()}`;
    if (names.has(key)) diagnostics.push(`duplicate body name ${body.name} in ${scope}`);
    names.set(key, body.id);
    if (!isRootComponent(body.componentId) && !componentIds.has(body.componentId as string))
      diagnostics.push(`body ${body.name} references missing component ${body.componentId}`);
    if (body.materialId && !findMaterial(design, body.materialId))
      diagnostics.push(`body ${body.name} references missing material ${body.materialId}`);
    for (const featureId of body.featureIds ?? [])
      if (!featureIds.has(featureId))
        diagnostics.push(`body ${body.name} references missing feature ${featureId}`);
  }
  for (const group of normalizeRigidGroups(design)) {
    if (group.instanceIds.length < 2)
      diagnostics.push(`rigid group ${group.name} has fewer than two components`);
    for (const id of group.instanceIds)
      if (!componentIds.has(id))
        diagnostics.push(`rigid group ${group.name} references missing component ${id}`);
  }
  if (
    !isRootComponent(design.activeComponentId) &&
    !componentIds.has(design.activeComponentId as string)
  )
    diagnostics.push(`active component ${design.activeComponentId} does not exist`);
  return [...new Set(diagnostics)];
}
