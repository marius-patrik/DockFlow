import type { IllustratorWorkspaceSettings } from './workspace-settings-types';

/**
 * Export the synced Illustrator record as a versioned JSON profile
 * file: live settings plus the named layer stack in merge order.
 * `parseIllustratorProfile` reads it back junk-tolerantly.
 */
export function exportIllustratorProfile(
  settings: IllustratorWorkspaceSettings,
  name: string,
): string {
  const { profileLayers, ...live } = settings;
  return JSON.stringify(
    {
      kind: 'dockflow-illustrator-profile',
      version: 1,
      name: name.trim().slice(0, 80) || 'Illustrator profile',
      settings: live,
      layers: profileLayers,
    },
    null,
    2,
  );
}
