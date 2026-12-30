import type { CommandArgument } from './palette/command-argument';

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
   * Default when-clause expression (.agents/notes/plans/vscode-when-clauses.md):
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

/** Mutable keybinding registry state shared by the split keybindings units. */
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
