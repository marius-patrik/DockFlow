import type { TFunction } from 'i18next';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import { useAppStore } from '@/store/app-store';
import { signOutGuard } from './sign-out-guard';

type Translate = TFunction<'translation', undefined>;

/**
 * The one sign-out path: clean buffers sign out immediately; unsaved
 * files are named in a confirm dialog first, and cancelling keeps the
 * session (and the work) untouched. Returns whether sign-out ran.
 */
export async function requestSignOut(
  t: Translate,
  doSignOut: () => Promise<void>,
): Promise<boolean> {
  const guard = signOutGuard(useAppStore.getState().dirtyFiles);
  if (
    guard.needsConfirm &&
    !(await requestConfirm({
      title: t('confirmDialog.signOutDirtyTitle', { count: guard.unsavedPaths.length }),
      description: t('confirmDialog.signOutDirtyBody', {
        files: guard.unsavedPaths.join(', '),
      }),
      actionLabel: t('confirmDialog.signOutAnyway'),
      destructive: true,
    }))
  ) {
    return false;
  }
  await doSignOut();
  return true;
}
