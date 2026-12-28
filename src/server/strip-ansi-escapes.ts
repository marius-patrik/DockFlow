/**
 * Remove ANSI SGR colour sequences (ESC [ params m) from CLI output
 * before parsing it. Scanned by code point so the escape character
 * stays explicit; anything that is not a complete SGR sequence is
 * preserved verbatim.
 */
export function stripAnsiEscapes(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) === 0x1b && text[i + 1] === '[') {
      let end = i + 2;
      while (end < text.length && /[0-9;]/.test(text.charAt(end))) end += 1;
      if (text[end] === 'm') {
        i = end;
        continue;
      }
    }
    out += text[i];
  }
  return out;
}
