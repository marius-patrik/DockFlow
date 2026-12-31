import { parseViewsContainers } from './parse-views-containers';
import type {
  ViewsContainer,
  ViewsContainerLocation,
  ViewsContainersIssue,
} from './views-containers-types';

export interface ViewsContainerRegistry {
  containers: ViewsContainer[];
  byLocation: Record<ViewsContainerLocation, ViewsContainer[]>;
  issues: ViewsContainersIssue[];
}

/**
 * Merge several extensions' contributions into one registry.
 * Container ids are global across locations and extensions: the
 * first declaration wins and every later one is named as a
 * duplicate with both extensions, never silently replacing it.
 */
export function mergeViewsContainers(
  contributions: { extensionId: string; viewsContainers: unknown }[],
): ViewsContainerRegistry {
  const containers: ViewsContainer[] = [];
  const issues: ViewsContainersIssue[] = [];
  const owner = new Map<string, string>();
  for (const contribution of contributions) {
    const parsed = parseViewsContainers(contribution.viewsContainers, contribution.extensionId);
    issues.push(...parsed.issues);
    for (const container of parsed.containers) {
      const existing = owner.get(container.id);
      if (existing !== undefined) {
        issues.push({
          code: 'duplicate-id',
          message:
            `View container ${container.id} from ${contribution.extensionId} ` +
            `duplicates the one from ${existing}; first declaration wins`,
          id: container.id,
          location: container.location,
        });
        continue;
      }
      owner.set(container.id, contribution.extensionId);
      containers.push(container);
    }
  }
  const byLocation: Record<ViewsContainerLocation, ViewsContainer[]> = {
    activitybar: [],
    panel: [],
    secondarySidebar: [],
  };
  for (const container of containers) byLocation[container.location].push(container);
  return { containers, byLocation, issues };
}
