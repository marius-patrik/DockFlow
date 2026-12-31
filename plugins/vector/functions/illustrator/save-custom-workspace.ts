import type { CustomWorkspace, WorkspacePreset } from './workspace';

export function saveCustomWorkspace(
  workspaces: CustomWorkspace[],
  preset: WorkspacePreset,
  name: string,
  shortcuts: Record<string, string>,
  customToolbar: string[],
): CustomWorkspace[] {
  const id = `custom-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const entry: CustomWorkspace = {
    ...preset,
    id,
    label: name,
    custom: true,
    shortcuts,
    customToolbar,
  };
  return [...workspaces.filter((w) => w.id !== id), entry];
}
