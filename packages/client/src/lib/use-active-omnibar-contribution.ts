import { useSyncExternalStore } from 'react';
import { useAppStore } from '@/store/app-store';
import { type ActiveOmnibarContribution, listeners, omnibarState } from './omnibar';
import { resolveOmnibarContribution } from './resolve-omnibar-contribution';

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Contribution of the currently active panel, for rendering. */
export function useActiveOmnibarContribution(): ActiveOmnibarContribution | null {
  const activePanelId = useAppStore((state) => state.activePanelId);
  useSyncExternalStore(
    subscribe,
    () => omnibarState.version,
    () => omnibarState.version,
  );
  return resolveOmnibarContribution(activePanelId);
}
