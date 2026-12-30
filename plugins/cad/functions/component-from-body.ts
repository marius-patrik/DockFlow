import type { CadDesign } from '../cad-types';
import { cleanName } from './bodies-clean-name';
import { requireBody } from './bodies-require-body';
import { featuresForComponent } from './features-for-component';
import { isRootComponent } from './is-root-component';
import { normalizeBodies } from './normalize-bodies';

/**
 * New component from a body: the body's recorded features (or, when
 * none are recorded, every feature its component owns) move into a
 * new definition; the instance sits under the body's old component
 * and the body record follows it.
 */
export function componentFromBody(
  design: CadDesign,
  bodyId: string,
  ids: { definitionId: string; instanceId: string; name: string },
): { document: CadDesign; movedFeatureIds: string[] } {
  const body = requireBody(design, bodyId);
  const definitions = design.componentDefinitions ?? [];
  const components = design.components ?? [];
  if (definitions.some((entry) => entry.id === ids.definitionId))
    throw new Error(`duplicate CAD component definition ${ids.definitionId}`);
  if (components.some((entry) => entry.id === ids.instanceId))
    throw new Error(`duplicate CAD component ${ids.instanceId}`);
  const owned = featuresForComponent(design, body.componentId);
  const movedIds = new Set(
    body.featureIds?.length
      ? body.featureIds.filter((id) => design.features.some((feature) => feature.id === id))
      : owned.map((feature) => feature.id),
  );
  const otherBodies = normalizeBodies(design).filter((entry) => entry.id !== bodyId);
  for (const other of otherBodies) {
    const shared = (other.featureIds ?? []).filter((id) => movedIds.has(id));
    if (shared.length)
      throw new Error(`body ${other.name} also uses feature(s) ${shared.join(', ')}`);
  }
  const moved = design.features
    .filter((feature) => movedIds.has(feature.id))
    .map((feature) => ({ ...feature, componentId: ids.instanceId }));
  const document: CadDesign = {
    ...design,
    features: design.features.filter((feature) => !movedIds.has(feature.id)),
    componentDefinitions: [
      ...definitions,
      { id: ids.definitionId, name: cleanName(ids.name, body.name), features: moved },
    ],
    components: [
      ...components,
      {
        id: ids.instanceId,
        name: cleanName(ids.name, body.name),
        definitionId: ids.definitionId,
        parentId: isRootComponent(body.componentId) ? undefined : body.componentId,
        transform: { translation: [0, 0, 0], rotation: [0, 0, 0] },
      },
    ],
    bodies: normalizeBodies(design).map((entry) =>
      entry.id === bodyId
        ? { ...entry, componentId: ids.instanceId, featureIds: [...movedIds] }
        : entry,
    ),
  };
  return { document, movedFeatureIds: [...movedIds] };
}
