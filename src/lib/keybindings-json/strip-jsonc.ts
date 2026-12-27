import { jsoncCommentEnd } from './jsonc-comment-end';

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
    if (inString) {
      out += char;
      if (char === '\\') {
        out += source[i + 1] ?? '';
        i += 1;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }
    const commentEnd = jsoncCommentEnd(source, i);
    if (commentEnd >= 0) {
      out += ' ';
      i = commentEnd - 1;
    } else if (char === '"') {
      inString = true;
      out += char;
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
