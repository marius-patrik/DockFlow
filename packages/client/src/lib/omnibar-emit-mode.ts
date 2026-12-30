import { modeListeners, omnibarState } from './omnibar';

export function emitMode() {
  omnibarState.modeVersion += 1;
  for (const listener of modeListeners) listener();
}
