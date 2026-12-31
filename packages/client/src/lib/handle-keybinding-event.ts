/** Strangler shim: the single canonical keybinding registry lives in
 * @dockflow/lib/keybindings (#1730). Import from there in new code. */
export { handleKeybindingEvent } from '@dockflow/lib/keybindings';
