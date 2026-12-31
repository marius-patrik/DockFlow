import { type ConfirmOptions, confirmState, notifyConfirmListeners } from './confirm-state';

/** Ask the user to confirm; resolves false unless they pick the action. */
export function requestConfirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const entry = { ...options, id: confirmState.nextId++, resolve };
    if (confirmState.current) {
      confirmState.queue.push(entry);
      return;
    }
    confirmState.current = entry;
    notifyConfirmListeners();
  });
}
