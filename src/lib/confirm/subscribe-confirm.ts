import { type ConfirmListener, confirmState } from './confirm-state';

/** Host subscription: fires immediately with the pending request, if any. */
export function subscribeConfirm(listener: ConfirmListener): () => void {
  confirmState.listeners.add(listener);
  listener(confirmState.current);
  return () => confirmState.listeners.delete(listener);
}
