/**
 * Default pinned panels, in order. Single source for the app store's
 * initial state and the per-profile settings reset (a profile whose
 * layers do not set `general.pinnedPanels` starts from this list).
 */
export const DEFAULT_PINNED_PANELS: readonly string[] = [
  'files',
  'git',
  'github',
  'flow',
  'data',
  'document',
  'code',
  'image',
  'agent',
  'browser',
  'keychain',
  'terminal',
  'appearance',
];
