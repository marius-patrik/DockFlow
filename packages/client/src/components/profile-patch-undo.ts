import i18n from '@/i18n';
import { restorePatch } from '@/lib/undo/restore-patch';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { recordVersion } from '@/lib/version-history/record-version';
import { showUndoToast } from './undo-toast';

/**
 * Apply a profile-switch patch with an Undo toast (UX §12): the
 * exact previous values of every touched key are captured before
 * applying, so Undo restores the prior profile/settings without
 * clobbering unrelated changes made since the switch.
 */
export function applyProfilePatchWithUndo(
  previous: Record<string, unknown>,
  patch: Record<string, unknown>,
  profileLabel: string,
  alreadyApplied = false,
): void {
  recordVersion('profile', 'active', profileLabel, previous);
  const restore = restorePatch(previous, patch);
  if (!alreadyApplied) updateSettingsValues(patch);
  showUndoToast(
    i18n.t('dataLoss.profileApplied', { profile: profileLabel }),
    () => updateSettingsValues(restore),
    'profile-switch-undo',
  );
}
