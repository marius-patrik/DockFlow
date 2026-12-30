import { bindingFromEvent } from './binding-from-event';
import { handleBinding } from './handle-binding';
import { keybindingsState } from './keybindings';

function isTypingTarget(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  if (!target) return false;
  return Boolean(target.closest('input, textarea, [contenteditable="true"], .monaco-editor'));
}

/** Global keydown handler; install once in the shell. Returns true if handled. */
export function handleKeybindingEvent(event: KeyboardEvent): boolean {
  if (keybindingsState.captureActive) return false;
  const binding = bindingFromEvent(event);
  if (!binding) return false;
  if (!handleBinding(binding, isTypingTarget(event))) return false;
  event.preventDefault();
  event.stopPropagation();
  return true;
}
