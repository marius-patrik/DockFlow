import { BUILTIN_VIEW_CONTAINER_IDS, type ViewsContainer } from './views-containers-types';

export interface ContainerViewsAudit {
  /** Declared containers no view targets: they would render empty. */
  containersWithoutViews: string[];
  /** `contributes.views` keys that are neither built-in nor declared. */
  unknownViewTargets: string[];
}

/**
 * Cross-check declared containers against the container ids that
 * `contributes.views` keys views by (built-ins always resolve).
 */
export function auditContainerViews(
  containers: ViewsContainer[],
  viewTargetIds: string[],
): ContainerViewsAudit {
  const declared = new Set(containers.map((container) => container.id));
  const targeted = new Set(viewTargetIds);
  return {
    containersWithoutViews: containers
      .map((container) => container.id)
      .filter((id) => !targeted.has(id)),
    unknownViewTargets: [...targeted].filter(
      (id) => !declared.has(id) && !(BUILTIN_VIEW_CONTAINER_IDS as readonly string[]).includes(id),
    ),
  };
}
