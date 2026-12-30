/** Unescape an OSC 633 `E` command line: hooks escape `\` as `\\` and
 * `;` as `\x3b` (the VS Code shell-integration convention). */
export function unescapeOsc633Command(raw: string): string {
  return raw.replace(/\\x3b/g, ';').replace(/\\\\/g, '\\');
}
