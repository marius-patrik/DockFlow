import { omnibarState } from './omnibar';
import { emitMode } from './omnibar-emit-mode';

/** Set the omnibar context: true = Workspace (global search/palette),
 * false = the active panel's contribution. Driven by the navigator
 * select; legacy name kept for existing callers. */
export function setOmnibarGlobalMode(on: boolean) {
  if (omnibarState.workspaceOverride === on) return;
  omnibarState.workspaceOverride = on;
  emitMode();
}
