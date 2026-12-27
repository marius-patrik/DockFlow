/**
 * JSONC -> JSON: strip `//` and block comments plus trailing commas,
 * never inside string literals. VS Code accepts all three in
 * keybindings.json, so pasted documents parse unchanged.
 */
export function stripJsonc(source: string): string {
  let out = '';
  let inString = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    const next = source[i + 1] ?? '';
    if (inString) {
      out += char;
      if (char === '\\') {
        out += next;
        i += 1;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }
    if (char === '"') {
      inString = true;
      out += char;
    } else if (char === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') i += 1;
      out += '\n';
    } else if (char === '/' && next === '*') {
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
      i += 1;
      out += ' ';
    } else if (char === ',') {
      let lookahead = i + 1;
      while (lookahead < source.length && /\s/.test(source[lookahead])) lookahead += 1;
      if (source[lookahead] !== ']' && source[lookahead] !== '}') out += char;
    } else {
      out += char;
    }
  }
  return out;
}
