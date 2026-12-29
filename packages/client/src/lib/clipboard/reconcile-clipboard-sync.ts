/**
 * Optimistic clipboard mutations apply locally first (instant echo,
 * UX §10); the server sync then reconciles. On failure the local
 * change rolls back and the user hears why, so this device never
 * silently disagrees with the account. `rollback` returns false when
 * a newer local change already superseded the optimistic one — then
 * there is nothing to undo and no toast to show.
 */
export function reconcileClipboardSync(
  sync: Promise<void>,
  rollback: () => boolean,
  notify: () => void,
): Promise<boolean> {
  return sync.then(
    () => true,
    () => {
      if (rollback()) notify();
      return false;
    },
  );
}
