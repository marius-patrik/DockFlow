import {
  pendingRevealHolder,
  REVEAL_LINE_EVENT,
  type RevealLineRequest,
} from '@dockflow/plugin-code/functions/outline';

export function requestLineReveal(
  path: string,
  line: number,
  match?: RevealLineRequest['match'],
): void {
  pendingRevealHolder.current = { path, line, ...(match ? { match } : {}) };
  window.dispatchEvent(
    new CustomEvent<RevealLineRequest>(REVEAL_LINE_EVENT, { detail: pendingRevealHolder.current }),
  );
}
