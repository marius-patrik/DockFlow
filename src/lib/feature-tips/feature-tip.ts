/**
 * Feature discovery rotation (UX phase 22, §2): one subtle
 * "did you know" tip in the empty-state launchpad, capped at one per
 * calendar day, never modal. Copy lives in i18n as
 * `featureTip.<id>`; the registry only carries the stable id and
 * where "Try it" lands — a panel, the command palette, or a command.
 */
export type FeatureTipDestination =
  { kind: 'panel'; panelId: string } | { kind: 'palette' } | { kind: 'command'; commandId: string };

export interface FeatureTip {
  id: string;
  destination: FeatureTipDestination;
}

export const FEATURE_TIPS: FeatureTip[] = [
  { id: 'paletteSearch', destination: { kind: 'palette' } },
  { id: 'profiles', destination: { kind: 'panel', panelId: 'settings' } },
  { id: 'shellLayout', destination: { kind: 'command', commandId: 'view.edit-shell-layout' } },
  { id: 'clipboardHistory', destination: { kind: 'command', commandId: 'edit.clipboard-history' } },
  { id: 'shortcuts', destination: { kind: 'command', commandId: 'help.shortcuts' } },
  { id: 'uiZoom', destination: { kind: 'command', commandId: 'view.zoom-in' } },
  { id: 'contextMenus', destination: { kind: 'panel', panelId: 'settings' } },
  { id: 'problems', destination: { kind: 'panel', panelId: 'problems' } },
];

export interface FeatureTipState {
  dismissed: string[];
  /** Local calendar day (YYYY-MM-DD) a tip last showed, or null. */
  lastShownDay: string | null;
  lastShownId: string | null;
  optedOut: boolean;
}

export const EMPTY_FEATURE_TIP_STATE: FeatureTipState = {
  dismissed: [],
  lastShownDay: null,
  lastShownId: null,
  optedOut: false,
};
