import { setOmnibarGlobalMode } from './set-omnibar-global-mode';

/** Navigator select picked a panel/file/etc.: omnibar follows it. */
export function setOmnibarPanelContext() {
  setOmnibarGlobalMode(false);
}
