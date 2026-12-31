/** Strangler shim: context-key state is single in
 * @dockflow/lib/keybinding-when/context-keys, read by the canonical
 * keybinding registry (#1730). Import from there in new code. */
export { clearContextKeys } from '@dockflow/lib/keybinding-when/context-keys';
