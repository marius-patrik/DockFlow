import {
  pendingRevealHolder,
  type RevealLineRequest,
} from '@dockflow/plugin-code/functions/outline';

/** Take the parked reveal request for `path`, if any (one-shot). */
export function consumePendingReveal(path: string | null): RevealLineRequest | null {
  if (!path || pendingRevealHolder.current?.path !== path) return null;
  const request = pendingRevealHolder.current;
  pendingRevealHolder.current = null;
  return request;
}
