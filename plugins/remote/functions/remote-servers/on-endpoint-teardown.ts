import { activeEndpointState } from './active-endpoint-state';

/**
 * Register cleanup that must run when the active server changes
 * (close sockets, drop per-server clients). Handlers run before
 * subscribers are notified, and a throwing handler never blocks the
 * switch or the remaining handlers.
 */
export function onEndpointTeardown(handler: () => void): () => void {
  activeEndpointState.teardownHandlers.add(handler);
  return () => activeEndpointState.teardownHandlers.delete(handler);
}
