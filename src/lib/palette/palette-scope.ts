/**
 * Scoped search chips for the command palette (UX §2, TODO row 37):
 * one query searches everything, a chip narrows the visible groups
 * without retyping. Layout/profile/git/account actions are commands
 * in the user's mental model, so they ride the Commands scope.
 */
export type PaletteScope =
  'all' | 'commands' | 'panels' | 'files' | 'conversations' | 'settings' | 'help';

export type PaletteGroup =
  | 'panel-actions'
  | 'commands'
  | 'panels'
  | 'layout'
  | 'profiles'
  | 'git'
  | 'account'
  | 'settings'
  | 'help'
  | 'conversations'
  | 'files';

export const PALETTE_SCOPES: PaletteScope[] = [
  'all',
  'commands',
  'panels',
  'files',
  'conversations',
  'settings',
  'help',
];

export const PALETTE_SCOPE_GROUPS: Record<Exclude<PaletteScope, 'all'>, PaletteGroup[]> = {
  commands: ['panel-actions', 'commands', 'layout', 'profiles', 'git', 'account'],
  panels: ['panels'],
  files: ['files'],
  conversations: ['conversations'],
  settings: ['settings'],
  help: ['help'],
};
