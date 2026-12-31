/** Strangler shim: the single canonical keybinding registry lives in
 * @dockflow/lib/keybindings (#1730). Import from there in new code. */
export { getBindingOverrides } from '@dockflow/lib/keybindings';
