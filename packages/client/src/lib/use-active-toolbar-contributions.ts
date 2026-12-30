import { useSyncExternalStore } from 'react';
import { subscribeToolbarFocus } from '@/lib/subscribe-toolbar-focus';
import { toolbarFocusVersion } from '@/lib/toolbar-focus-version';
import { useAppStore } from '@/store/app-store';
import { type MergedContributions, toolbarState } from './toolbar';
import { mergedFor } from './toolbar-merged-for';
import { subscribe } from './toolbar-subscribe';

let cachedVersion = -1;

let cachedFocusVersion = -1;

let cachedActive: string | null = null;

let cachedMerged: MergedContributions = mergedFor(null);

/** Contributions of the currently active panel, merged across components. */
export function useActiveToolbarContributions(): MergedContributions {
  const activePanelId = useAppStore((state) => state.activePanelId);
  useSyncExternalStore(
    subscribe,
    () => toolbarState.version,
    () => toolbarState.version,
  );
  const focusVersion = useSyncExternalStore(
    subscribeToolbarFocus,
    toolbarFocusVersion,
    toolbarFocusVersion,
  );
  if (
    cachedVersion !== toolbarState.version ||
    cachedFocusVersion !== focusVersion ||
    cachedActive !== activePanelId
  ) {
    cachedVersion = toolbarState.version;
    cachedFocusVersion = focusVersion;
    cachedActive = activePanelId;
    cachedMerged = mergedFor(activePanelId);
  }
  return cachedMerged;
}
