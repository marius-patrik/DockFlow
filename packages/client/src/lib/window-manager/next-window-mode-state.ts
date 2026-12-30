import type { WindowModeKind, WindowModeState } from './window-mode';

/** Entering the mode already active toggles it off; other kind switches. */
export function nextWindowModeState(
  current: WindowModeState | null,
  kind: WindowModeKind,
  panelId: string,
): WindowModeState | null {
  if (current && current.kind === kind && current.panelId === panelId) return null;
  return { kind, panelId };
}
