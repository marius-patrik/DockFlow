import type { CustomWorkspace } from './workspace';

export const deleteCustomWorkspace = (
  workspaces: CustomWorkspace[],
  id: string,
): CustomWorkspace[] => workspaces.filter((w) => w.id !== id);
