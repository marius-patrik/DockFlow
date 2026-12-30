import { useAppStore } from '@/store/app-store';
import type { ActiveOmnibarContribution } from './omnibar';
import { resolveOmnibarContribution } from './resolve-omnibar-contribution';

/** Contribution of the currently active panel, resolved fresh. Use at event
 * time (submit/suggestions/keyboard) so closures are never stale. */
export function getActiveOmnibarContribution(): ActiveOmnibarContribution | null {
  return resolveOmnibarContribution(useAppStore.getState().activePanelId);
}
