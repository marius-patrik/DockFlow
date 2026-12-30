import { useSyncExternalStore } from 'react';
import { subscribeToolbarFocus } from '@/lib/subscribe-toolbar-focus';
import { toolbarFocusVersion } from '@/lib/toolbar-focus-version';
import { cachedFor, type MergedContributions, toolbarState } from './toolbar';
import { mergedFor } from './toolbar-merged-for';
import { subscribe } from './toolbar-subscribe';

export function useToolbarContributionsFor(panelId: string): MergedContributions {
  const currentVersion = useSyncExternalStore(
    subscribe,
    () => toolbarState.version,
    () => toolbarState.version,
  );
  const focusVersion = useSyncExternalStore(
    subscribeToolbarFocus,
    toolbarFocusVersion,
    toolbarFocusVersion,
  );
  const cached = cachedFor.get(panelId);
  if (cached && cached.version === currentVersion && cached.focusVersion === focusVersion) {
    return cached.merged;
  }
  const merged = mergedFor(panelId);
  cachedFor.set(panelId, { version: currentVersion, focusVersion, merged });
  return merged;
}
