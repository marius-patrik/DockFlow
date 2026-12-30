import { useSyncExternalStore } from 'react';
import { modeListeners, type OmnibarModeState, omnibarState } from './omnibar';
import { setOmnibarGlobalMode } from './set-omnibar-global-mode';
import { useActiveOmnibarContribution } from './use-active-omnibar-contribution';

function subscribeMode(listener: () => void): () => void {
  modeListeners.add(listener);
  return () => modeListeners.delete(listener);
}

export function useOmnibarMode(): OmnibarModeState {
  const active = useActiveOmnibarContribution();
  useSyncExternalStore(
    subscribeMode,
    () => omnibarState.modeVersion,
    () => omnibarState.modeVersion,
  );
  return {
    mode:
      omnibarState.workspaceOverride || omnibarState.paletteOpen || !active ? 'global' : 'panel',
    workspaceContext: omnibarState.workspaceOverride,
    globalOverride: omnibarState.workspaceOverride,
    paletteOpen: omnibarState.paletteOpen,
    setGlobalOverride: setOmnibarGlobalMode,
  };
}
