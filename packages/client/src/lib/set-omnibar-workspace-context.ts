import { setOmnibarGlobalMode } from './set-omnibar-global-mode';

/** Navigator select picked Workspace: omnibar searches globally. */
export function setOmnibarWorkspaceContext() {
  setOmnibarGlobalMode(true);
}
