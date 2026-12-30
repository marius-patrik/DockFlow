import { listeners, toolbarFocusState } from './toolbar-focus';

export function emit() {
  toolbarFocusState.version += 1;
  for (const listener of listeners) listener();
}
