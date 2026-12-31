import { confirmState, notifyConfirmListeners } from './confirm-state';

/** Test-only reset so suites never leak a pending prompt. */
export function resetConfirmForTests(): void {
  confirmState.current?.resolve(false);
  for (const entry of confirmState.queue) entry.resolve(false);
  confirmState.current = null;
  confirmState.queue.length = 0;
  notifyConfirmListeners();
}
