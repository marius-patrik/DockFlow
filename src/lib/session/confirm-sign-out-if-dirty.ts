import { requestConfirm } from '@/lib/confirm/request-confirm';

/**
 * Session safety (UX §12): sign-out warns when unsaved work exists,
 * naming how many files are dirty; a clean session signs out
 * immediately with no prompt.
 */
export async function confirmSignOutIfDirty(
  dirtyFiles: Readonly<Record<string, boolean>>,
  copy: { title: string; body: (count: number) => string; actionLabel: string },
): Promise<boolean> {
  const dirty = Object.values(dirtyFiles).filter(Boolean).length;
  if (dirty === 0) return true;
  return requestConfirm({
    title: copy.title,
    description: copy.body(dirty),
    actionLabel: copy.actionLabel,
    destructive: true,
  });
}
