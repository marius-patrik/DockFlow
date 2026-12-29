/** Every registered panel id, in palette/sidebar order. */
export const PANEL_IDS = [
  'files',
  'git',
  'github',
  'flow',
  'data',
  'agent',
  'browser',
  'keychain',
  'document',
  'image',
  'slide',
  'sheet',
  'illustrator',
  'terminal',
  'problems',
  'remote',
  'blender',
  'kicad',
  'cad',
  'music',
  'video',
  'settings',
  'layout',
  'appearance',
] as const;

export type PanelId = (typeof PANEL_IDS)[number];
