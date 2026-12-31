/** Read a theme variable's computed value (for Monaco/xterm/Mermaid). */
export function computedThemeVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
