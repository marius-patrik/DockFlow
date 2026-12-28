/** Panel state kinds (UX §3): every panel designs for each of these. */
export type PanelStateKind =
  | 'empty'
  | 'loading'
  | 'error'
  | 'success'
  | 'offline'
  | 'signed-out'
  | 'no-permission'
  | 'too-large'
  | 'corrupt'
  | 'partial-failure'
  | 'conflict';

export const PANEL_STATE_KINDS: readonly PanelStateKind[] = [
  'empty',
  'loading',
  'error',
  'success',
  'offline',
  'signed-out',
  'no-permission',
  'too-large',
  'corrupt',
  'partial-failure',
  'conflict',
];
