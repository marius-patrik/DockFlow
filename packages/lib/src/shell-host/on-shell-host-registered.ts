import { shellHostState } from './shell-host-state';
import type { ShellHost } from './shell-host-types';

/**
 * Run `listener` with the shell host once it registers (immediately when
 * it already has). Registration merges, so the listener may run more
 * than once — guard one-shot subscriptions at the call site.
 */
export function onShellHostRegistered(listener: (host: ShellHost) => void): () => void {
  shellHostState.listeners.add(listener);
  if (shellHostState.registered) listener(shellHostState.host);
  return () => shellHostState.listeners.delete(listener);
}
