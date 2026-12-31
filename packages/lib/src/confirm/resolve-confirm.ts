import { confirmState, notifyConfirmListeners } from './confirm-state';

/** Host-only: settle the visible request and advance the queue. */
export function resolveConfirm(id: number, value: boolean): void {
  if (!confirmState.current || confirmState.current.id !== id) return;
  const settled = confirmState.current;
  confirmState.current = confirmState.queue.shift() ?? null;
  settled.resolve(value);
  notifyConfirmListeners();
}
