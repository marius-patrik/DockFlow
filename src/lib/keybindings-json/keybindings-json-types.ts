/** One validated keybindings.json entry, in Dockflow binding format. */
export interface KeybindingJsonEntry {
  /** Dockflow binding, e.g. `mod+shift+p` or chord `mod+k mod+s`. */
  binding: string;
  commandId: string;
  /** VS Code removal form (`"command": "-id"`): unbind this command. */
  remove: boolean;
  whenClause: string;
  /**
   * Whether the document entry carried a `when` field at all. Absent
   * on a bind entry means unconditional (VS Code semantics); on a
   * removal entry it distinguishes "leave the clause alone" from an
   * explicit clause (possibly `''`, cleared) to retain while unbound.
   */
  hasWhenClause?: boolean;
}

export interface ParseKeybindingsJsonResult {
  entries: KeybindingJsonEntry[];
  /** Blocking problems, `[index].field: message`. */
  errors: string[];
  /** Non-blocking notes (unknown command, args, duplicates). */
  warnings: string[];
}

export interface KeybindingsLayer {
  overrides: Record<string, string>;
  whenClauses: Record<string, string>;
}
