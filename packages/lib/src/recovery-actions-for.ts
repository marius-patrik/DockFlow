import type { LocationAvailability, LocationKind } from '@dockflow/lib/music-residency';
import type { RecoveryAction } from '@dockflow/lib/music-residency-depth';

/** One-click recovery for an unavailable copy, most direct first. */
export function recoveryActionsFor(input: {
  kind: LocationKind;
  availability: LocationAvailability;
  hasOtherPlayableCopy?: boolean | undefined;
}): RecoveryAction[] {
  const actions: RecoveryAction[] = [];
  if (input.kind === 'client' && input.availability === 'permission-needed')
    actions.push('regrant-permission', 'rescan-folder');
  if (input.kind === 'client' && input.availability === 'missing')
    actions.push('rescan-folder', 'pick-folder-again');
  if (input.availability === 'offline') actions.push('rescan-folder');
  if (input.hasOtherPlayableCopy) actions.push('play-other-copy');
  if (input.availability !== 'available') actions.push('remove-copy');
  return [...new Set(actions)];
}
