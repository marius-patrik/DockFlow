import type { BlenderNodeGroup } from '../scene-types';

export function requireEditable(group: BlenderNodeGroup): void {
  if (group.linked)
    throw new Error(
      `Group ${group.name} is linked from ${group.linked.source}; make it local first`,
    );
}
