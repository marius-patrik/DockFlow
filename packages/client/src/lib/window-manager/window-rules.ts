import type { SnapZone } from './window-types';

/**
 * Window rules (.agents/notes/plans/desktop-tiling.md slice 2): general
 * customisation data deciding how a panel opens — floating or tiled,
 * optionally snapped, always-on-top, or on a named workspace. Rules
 * are matched by panel id pattern: exact id, or a glob where `*`
 * matches any run (e.g. `editor:*`, `browser:*`). The most specific
 * match wins (exact beats glob; longer literal part beats shorter;
 * ties keep declaration order), so a broad rule can be overridden
 * per panel.
 */
export interface WindowRule {
  /** Panel id or glob pattern (`*` = any run of characters). */
  match: string;
  mode: 'floating' | 'tiled';
  snapZone?: SnapZone;
  alwaysOnTop?: boolean;
  /** Workspace slot id the panel belongs on. */
  workspaceId?: string;
}

export const SNAP_ZONES: SnapZone[] = [
  'left-half',
  'right-half',
  'top-half',
  'bottom-half',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
  'full',
];

export type WindowRuleError = 'match-required' | 'match-duplicate' | 'snap-requires-floating';
