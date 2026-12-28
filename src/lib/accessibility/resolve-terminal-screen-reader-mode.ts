/**
 * Terminal screen-reader mode resolution (TODO row 43, UX §8): the web
 * cannot detect a running screen reader, so xterm's accessibility tree
 * (rows exposed as text, output announced) is on unless the user
 * explicitly turns `terminal.screenReaderMode` off.
 */
export function resolveTerminalScreenReaderMode(value: unknown): boolean {
  return value !== false;
}
