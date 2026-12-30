import type { CadDesign } from '../cad-types';
import { requireComponent } from './bodies-require-component';
import { normalizeBodies } from './normalize-bodies';
import { normalizeRigidGroups } from './normalize-rigid-groups';

/**
 * Body to component conversion, reverse direction: dissolve an
 * instance back into bodies of its parent (or root). Definition
 * features return to the design timeline; joints and rigid-group
 * memberships referencing the instance are removed and reported.
 */
export function componentToBody(
  design: CadDesign,
  instanceId: string,
): { document: CadDesign; removedJointIds: string[]; removedGroupIds: string[] } {
  const instance = requireComponent(design, instanceId);
  const definitions = design.componentDefinitions ?? [];
  const definition = definitions.find((entry) => entry.id === instance.definitionId);
  const parentId = instance.parentId;
  const returned = (definition?.features ?? []).map((feature) => ({
    ...feature,
    ...(parentId === undefined ? {} : { componentId: parentId }),
  }));
  const definitionStillUsed = (design.components ?? []).some(
    (entry) => entry.id !== instanceId && entry.definitionId === instance.definitionId,
  );
  const removedJointIds = (design.joints ?? [])
    .filter(
      (joint) => joint.parentInstanceId === instanceId || joint.childInstanceId === instanceId,
    )
    .map((joint) => joint.id);
  const groups = normalizeRigidGroups(design);
  const removedGroupIds = groups
    .filter((group) => group.instanceIds.filter((id) => id !== instanceId).length < 2)
    .map((group) => group.id);
  const bodies = normalizeBodies(design).map((body) =>
    body.componentId === instanceId ? { ...body, componentId: parentId } : body,
  );
  if (!bodies.some((body) => body.componentId === parentId && body.name === instance.name)) {
    bodies.push({
      id: `body-from-${instanceId}`,
      name: instance.name,
      componentId: parentId,
      visible: true,
      featureIds: returned.map((feature) => feature.id),
    });
  }
  const document: CadDesign = {
    ...design,
    features: [...design.features, ...returned],
    componentDefinitions: definitionStillUsed
      ? definitions
      : definitions.filter((entry) => entry.id !== instance.definitionId),
    components: (design.components ?? [])
      .filter((entry) => entry.id !== instanceId)
      .map((entry) => (entry.parentId === instanceId ? { ...entry, parentId } : entry)),
    joints: (design.joints ?? []).filter((joint) => !removedJointIds.includes(joint.id)),
    rigidGroups: groups
      .filter((group) => !removedGroupIds.includes(group.id))
      .map((group) => ({
        ...group,
        instanceIds: group.instanceIds.filter((id) => id !== instanceId),
      })),
    bodies,
    activeComponentId:
      design.activeComponentId === instanceId ? parentId : design.activeComponentId,
  };
  return { document, removedJointIds, removedGroupIds };
}
