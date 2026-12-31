import type { CommandArgument } from './palette/command-argument';

/**
 * Central keybinding registry state. Commands register
 * {id, label, category, defaultBinding, handler}; user overrides live
 * in settings (`keybindings.overrides` / `keybindings.whenClauses`).
 * Behaviour lives in the one-function sibling modules
 * (register-command, handle-binding, binding-for, …), re-exported
 * here for the shell's `@/lib/keybindings` imports; this module owns
 * only the shared registry state they all mutate.
 */

export interface KeyCommand {
  id: string;
  label: string;
  category: string;
  defaultBinding: string;
  handler?: ((argument?: string) => void) | undefined;
  /** One value the palette collects inline before running (UX §2). */
  argument?: CommandArgument | undefined;
  /** Allow firing while typing in inputs/Monaco (default: only mod combos). */
  allowInInput?: boolean | undefined;
  /** Set on alias entries: the canonical command id this entry runs. */
  aliasOf?: string | undefined;
  /**
   * Context gate: the command only fires while this returns true.
   * Lets the same binding mean different things in different
   * sub-editors/panels (e.g. PCB schematic vs board `R` rotate);
   * a gated-off command never consumes the key.
   */
  /**
   * Default when-clause expression (.agents/plans/vscode-when-clauses.md):
   * the binding only fires while it holds in the context keys.
   * `keybindings.whenClauses` settings override it per command.
   */
  whenClause?: string | undefined;
  when?: () => boolean | undefined;
}

/**
 * A command alias: another id/title/category (e.g. a VS Code command id)
 * resolving to an existing Dockflow command. Aliases are data over the
 * shared registry — any profile/keymap can bind them via
 * `keybindings.overrides`, and they appear in the palette, shortcut
 * sheet and keybindings editor like canonical commands. An alias never
 * invents behaviour: it runs its target's handler, and only exists for
 * commands with a real handler.
 */
export interface CommandAlias {
  id: string;
  label: string;
  category: string;
  targetId: string;
  whenClause?: string | undefined;
  defaultBinding?: string | undefined;
  allowInInput?: boolean | undefined;
}

export const commands = new Map<string, KeyCommand>();

export const aliases = new Map<string, CommandAlias>();

export const listeners = new Set<() => void>();

export const CHORD_TIMEOUT_MS = 500;

export const keybindingsState: {
  overrides: Record<string, string>;
  whenClauseOverrides: Record<string, string>;
  version: number;
  captureActive: boolean;
  pendingChord: { stroke: string; typing: boolean; timer: ReturnType<typeof setTimeout> } | null;
} = {
  overrides: {},
  whenClauseOverrides: {},
  version: 0,
  captureActive: false,
  pendingChord: null,
};

export { bindingFor } from './binding-for';
export { bindingFromEvent } from './binding-from-event';
export { bindingLabel } from './binding-label';
export { conflictsFor } from './conflicts-for';
export { formatBinding } from './format-binding';
export { getBindingOverrides } from './get-binding-overrides';
export { getWhenClauseOverrides } from './get-when-clause-overrides';
export { handleBinding } from './handle-binding';
export { handleKeybindingEvent } from './handle-keybinding-event';
export { isChordPrefix } from './is-chord-prefix';
export { isOverridden } from './is-overridden';
export { listActiveBindings } from './list-active-bindings';
export { listCommands } from './list-commands';
export { registerCommand } from './register-command';
export { registerCommandAlias } from './register-command-alias';
export { resolveCommandId } from './resolve-command-id';
export { runCommandById } from './run-command-by-id';
export { setBindingOverrides } from './set-binding-overrides';
export { setKeybindingCapture } from './set-keybinding-capture';
export { setWhenClauseOverrides } from './set-when-clause-overrides';
export { useKeyCommand } from './use-key-command';
export { useKeybindingsVersion } from './use-keybindings-version';
export { whenClauseFor } from './when-clause-for';
