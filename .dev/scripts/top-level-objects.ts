/** Split a JS/TS array literal body into its top-level object literals,
 * string- and comment-aware, returning each object's start line + body. */
export function topLevelObjects(
  text: string,
  arrayStart: number,
): { line: number; body: string }[] {
  const objects: { line: number; body: string }[] = [];
  let depth = 0;
  let objectStart = -1;
  let objectLine = 1;
  let line = text.slice(0, arrayStart).split('\n').length;
  let quote: string | null = null;
  let lineComment = false;
  let blockComment = false;
  for (let i = arrayStart; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1] ?? '';
    if (ch === '\n') line++;
    if (lineComment) {
      if (ch === '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      if (ch === '*' && next === '/') blockComment = false;
      continue;
    }
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '/' && next === '/') lineComment = true;
    else if (ch === '/' && next === '*') blockComment = true;
    else if (ch === "'" || ch === '"' || ch === '`') quote = ch;
    else if (ch === '{' || ch === '[') {
      if (depth === 1 && ch === '{') {
        objectStart = i;
        objectLine = line;
      }
      depth++;
    } else if (ch === '}' || ch === ']') {
      depth--;
      if (depth === 1 && ch === '}' && objectStart >= 0) {
        objects.push({
          line: objectLine,
          body: text.slice(objectStart, i + 1),
        });
        objectStart = -1;
      }
      if (depth === 0) break;
    }
  }
  return objects;
}
