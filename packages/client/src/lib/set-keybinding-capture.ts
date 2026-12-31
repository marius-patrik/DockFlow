import { keybindingsState } from './keybindings';

/** While Settings captures a new binding, global commands must not fire. */
export function setKeybindingCapture(active: boolean) {
  keybindingsState.captureActive = active;
}
