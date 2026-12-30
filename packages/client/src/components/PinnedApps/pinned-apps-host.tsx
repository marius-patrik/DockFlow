import { PinnedActivityBarHorizontal } from './pinned-activity-bar-horizontal';
import { PinnedFloatingDock } from './pinned-floating-dock';
import { usePinnedContextActions } from './use-pinned-context-actions';
import { usePinnedPlacement } from './use-pinned-placement';

export function PinnedAppsHost({ position = 'bottom' }: { position?: 'top' | 'bottom' }) {
  usePinnedContextActions();
  const placement = usePinnedPlacement();
  if (position === 'top') {
    return placement === 'activity-bar-top' ? <PinnedActivityBarHorizontal position="top" /> : null;
  }
  if (placement === 'activity-bar-bottom') return <PinnedActivityBarHorizontal position="bottom" />;
  if (placement === 'dock-floating') return <PinnedFloatingDock />;
  return null;
}
