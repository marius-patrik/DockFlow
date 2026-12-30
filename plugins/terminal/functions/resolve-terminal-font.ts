/**
 * Terminal font resolution (UX checklist §5): an explicit
 * `terminal.fontFamily` wins; otherwise the terminal follows the
 * editor font (`editor.fontFamily`); otherwise the profile mono stack
 * (`--font-mono`, passed in by the caller); finally the generic mono
 * stack so text always renders in a monospace face.
 */
export function resolveTerminalFont(
  terminalFontFamily: unknown,
  editorFontFamily: unknown,
  profileMonoStack: string,
): string {
  for (const candidate of [terminalFontFamily, editorFontFamily, profileMonoStack]) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
  }
  return 'ui-monospace, monospace';
}
