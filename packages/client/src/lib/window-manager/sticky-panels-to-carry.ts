/**
 * Sticky panels to carry into the target workspace: those sticky and
 * currently open (visible or minimized) here. They reopen there; the
 * source workspace's saved blob still holds them, so returning
 * restores them too — a sticky window is on every workspace.
 */
export function stickyPanelsToCarry(sticky: string[], openPanelIds: string[]): string[] {
  const open = new Set(openPanelIds);
  return [...new Set(sticky)].filter((id) => open.has(id));
}
