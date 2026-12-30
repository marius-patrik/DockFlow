/**
 * True when a `/` at the cursor opens a regex literal rather than
 * division: the previous significant output token cannot end an
 * expression. Regex bodies may contain quotes/backticks that would
 * otherwise be misread as string/template starts and swallow the
 * rest of the file (the absence gate's blind spot, 2026-12-30).
 */
export function regexAllowed(out: string): boolean {
  const prev = out.replace(/\s+$/, '');
  if (prev === '') return true;
  if (/(?:return|typeof|case|in|of|new|delete|void|instanceof|yield|await)$/.test(prev)) {
    return true;
  }
  return '(,=:[!&|?{};+-*%<>^~'.includes(prev.at(-1) as string);
}
