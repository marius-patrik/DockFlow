/** One validated keybindings.json entry, in Dockflow binding format. */
export interface KeybindingJsonEntry {
  /** Dockflow binding, e.g. `mod+shift+p` or chord `mod+k mod+s`. */
  binding: string;
  commandId: string;
  /** VS Code removal form (`"command": "-id"`): unbind this command. */
  remove: boolean;
  whenClause: string;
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
