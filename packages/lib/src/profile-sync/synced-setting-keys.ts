/**
 * Per-account synced panel state (Postgres/profile sync tranche):
 * these keys ride the account settings record (`user_settings`,
 * localStorage mirror + Postgres per account via the shell sync in
 * App.tsx), so panel setups follow the account across devices.
 * They are non-schema extras: `mergeWithDefaults` preserves them
 * verbatim and the Settings panel carries the live values through
 * its persist path. The account-scoped localStorage mirror each
 * panel already used stays as the offline/first-paint copy and the
 * migration source for state saved before this sync existed.
 */
export const KICAD_CALCULATOR_SETUPS_KEY = 'kicad.calculatorSetups';
export const KICAD_SIMULATION_SETUPS_KEY = 'kicad.simulationSetups';
export const KICAD_SIMULATION_SETUPS_IN_PROJECT_FILE_KEY = 'kicad.simulationSetupsInProjectFile';
export const KICAD_ZONE_REFILL_POLICY_KEY = 'kicad.zoneRefillPolicy';
export const KICAD_VIEW3D_PRESENTATION_KEY = 'kicad.view3dPresentation';
export const ILLUSTRATOR_WORKSPACE_SETTINGS_KEY = 'illustrator.workspaceSettings';
export const BLENDER_LAYOUT_SETTINGS_KEY = 'blender.layoutSettings';
export const BLENDER_WORKSPACE_LAYOUT_KEY = 'blender.workspaceLayout';

export const SYNCED_SETTING_KEYS = [
  KICAD_CALCULATOR_SETUPS_KEY,
  KICAD_SIMULATION_SETUPS_KEY,
  KICAD_SIMULATION_SETUPS_IN_PROJECT_FILE_KEY,
  KICAD_ZONE_REFILL_POLICY_KEY,
  KICAD_VIEW3D_PRESENTATION_KEY,
  ILLUSTRATOR_WORKSPACE_SETTINGS_KEY,
  BLENDER_LAYOUT_SETTINGS_KEY,
  BLENDER_WORKSPACE_LAYOUT_KEY,
] as const;
