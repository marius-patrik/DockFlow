const ANSI_VARS = [
  '--terminal-black',
  '--terminal-red',
  '--terminal-green',
  '--terminal-yellow',
  '--terminal-blue',
  '--terminal-magenta',
  '--terminal-cyan',
  '--terminal-white',
  '--terminal-bright-black',
  '--terminal-bright-red',
  '--terminal-bright-green',
  '--terminal-bright-yellow',
  '--terminal-bright-blue',
  '--terminal-bright-magenta',
  '--terminal-bright-cyan',
  '--terminal-bright-white',
] as const;

export interface TerminalSchemeColours {
  background?: string | undefined;
  foreground?: string | undefined;
  cursor?: string | undefined;
  selection?: string | undefined;
  selectedText?: string | undefined;
  link?: string | undefined;
  /** 16 ANSI colours in order, holes allowed. */
  ansi: Array<string | undefined>;
}

/**
 * Shared Windows Terminal / iTerm2 mapping: terminal vars plus the
 * shell surfaces a terminal scheme implies, so the whole app follows
 * the scheme instead of only the terminal panel.
 */
export function terminalSchemeVars(colours: TerminalSchemeColours): Record<string, string> {
  const vars: Record<string, string> = {};
  const set = (name: string, value: string | undefined) => {
    if (value) vars[name] = value;
  };
  set('--terminal-background', colours.background);
  set('--terminal-foreground', colours.foreground);
  set('--terminal-cursor', colours.cursor ?? colours.foreground);
  set('--terminal-selection', colours.selection);
  colours.ansi.forEach((value, index) => {
    // Extra entries past the 16 ANSI slots have no registered var.
    if (index < ANSI_VARS.length) set(ANSI_VARS[index] ?? '', value);
  });
  set('--background', colours.background);
  set('--foreground', colours.foreground);
  set('--card', colours.background);
  set('--card-foreground', colours.foreground);
  set('--popover', colours.background);
  set('--popover-foreground', colours.foreground);
  set('--sidebar', colours.background);
  set('--sidebar-foreground', colours.foreground);
  set('--editor-background', colours.background);
  set('--editor-foreground', colours.foreground);
  set('--editor-cursor', colours.cursor ?? colours.foreground);
  set('--editor-selection', colours.selection);
  set('--primary', colours.ansi[4]);
  set('--ring', colours.cursor ?? colours.ansi[4]);
  set('--sidebar-primary', colours.ansi[4]);
  if (colours.selectedText) set('--sidebar-primary-foreground', colours.selectedText);
  set('--accent', colours.selection);
  set('--accent-foreground', colours.selectedText ?? colours.foreground);
  set('--sidebar-accent', colours.selection);
  set('--sidebar-accent-foreground', colours.selectedText ?? colours.foreground);
  set('--link-color', colours.link);
  set('--editor-link', colours.link);
  return vars;
}
