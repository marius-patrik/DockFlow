import type { ComposerEnterDecision, ComposerKeyEvent, SendKeyMode } from './send-key-types';

/**
 * Enter contract for chat composers (UX phase 28).
 * - `enter` (stock): Enter sends, Shift+Enter adds a line,
 *   Cmd/Ctrl+Enter sends too.
 * - `mod-enter`: Enter and Shift+Enter add a line, Cmd/Ctrl+Enter
 *   sends — long prompts cannot send half-written.
 * IME composition and Alt+Enter never send in either mode.
 */
export function decideComposerEnter(
  mode: SendKeyMode,
  event: ComposerKeyEvent,
): ComposerEnterDecision {
  if (event.key !== 'Enter') return 'ignore';
  if (event.isComposing) return 'ignore';
  if (event.altKey) return 'newline';
  const mod = event.ctrlKey || event.metaKey;
  if (mode === 'mod-enter') return mod ? 'send' : 'newline';
  return event.shiftKey && !mod ? 'newline' : 'send';
}
