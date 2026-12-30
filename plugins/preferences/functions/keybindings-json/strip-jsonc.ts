import { jsoncCommentEnd } from './jsonc-comment-end';

/**
 * JSONC -> JSON: strip `//` and block comments plus trailing commas,
 * never inside string literals. VS Code accepts all three in
 * keybindings.json, so pasted documents parse unchanged. A leading
 * BOM (some editors write one) is dropped too.
 */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: single-pass scanner, moved verbatim in row 63 extraction
export function stripJsonc(input: string): string {
  const source = input.startsWith('\uFEFF') ? input.slice(1) : input;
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
      // Trailing comma: only whitespace and comments may intervene
      // before the closing bracket (`{ "a": 1, /* x */ }`).
      let lookahead = i + 1;
      for (;;) {
        while (lookahead < source.length && /\s/.test(source[lookahead] ?? '')) lookahead += 1;
        const commentEnd = jsoncCommentEnd(source, lookahead);
        if (commentEnd < 0) break;
        lookahead = commentEnd;
      }
      if (source[lookahead] !== ']' && source[lookahead] !== '}') out += char;
    } else {
      out += char;
    }
  }
  return out;
}
