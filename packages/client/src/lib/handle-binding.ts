import { bindingFor } from './binding-for';
import { isChordPrefix } from './is-chord-prefix';
import { CHORD_TIMEOUT_MS, keybindingsState } from './keybindings';
import { commandEnabled } from './keybindings-command-enabled';
import { listCommands } from './list-commands';
import { resolveCommandId } from './resolve-command-id';
import { whenClauseFor } from './when-clause-for';

function clearPendingChord() {
  if (keybindingsState.pendingChord) clearTimeout(keybindingsState.pendingChord.timer);
  keybindingsState.pendingChord = null;
}

function runBoundCommand(binding: string, typing: boolean): boolean {
  const candidates = listCommands().filter((command) => {
    if (!command.handler) return false;
    // An alias whose target is not currently registered must not swallow the key.
    if (
      command.aliasOf &&
      !listCommands().some((target) => target.id === resolveCommandId(command.id) && target.handler)
    )
      return false;
    if (!commandEnabled(command)) return false;
    if (bindingFor(command.id) !== binding) return false;
    if (typing && !binding.includes('mod') && !command.allowInInput) return false;
    return true;
  });
  // Panel-scoped commands (when-clause or function gate) win over
  // ungated shell commands on the same key, so e.g. Video's Ctrl+L
  // A–B loop beats the omnibar focus while the Video panel is active
  // and the shell binding keeps the key everywhere else.
  const scoped = candidates.filter(
    (command) => command.when !== undefined || whenClauseFor(command.id) !== '',
  );
  const winner = scoped[0] ?? candidates[0];
  if (!winner?.handler) return false;
  winner.handler();
  return true;
}

/**
 * Run the command bound to `binding`, if any. Used for keydowns forwarded
 * from proxied browser iframes, where the parent never sees the event.
 */
export function handleBinding(binding: string, typing = false): boolean {
  if (keybindingsState.captureActive) {
    clearPendingChord();
    return false;
  }
  if (keybindingsState.pendingChord) {
    const { stroke, typing: prefixTyping } = keybindingsState.pendingChord;
    clearPendingChord();
    if (binding === 'escape') return true;
    if (runBoundCommand(`${stroke} ${binding}`, typing || prefixTyping)) return true;
    // Not a chord completion: the held stroke's own command runs now,
    // then this key is processed normally below.
    runBoundCommand(stroke, prefixTyping);
  }
  if (isChordPrefix(binding)) {
    keybindingsState.pendingChord = {
      stroke: binding,
      typing,
      timer: setTimeout(() => {
        const pending = keybindingsState.pendingChord;
        keybindingsState.pendingChord = null;
        if (pending) runBoundCommand(pending.stroke, pending.typing);
      }, CHORD_TIMEOUT_MS),
    };
    return true;
  }
  return runBoundCommand(binding, typing);
}
