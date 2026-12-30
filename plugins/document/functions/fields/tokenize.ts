/** Tokenise keeping quoted strings and nested { … } groups whole. */
export function tokenize(text: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < text.length) {
    while (i < text.length && /\s/.test(text[i] ?? '')) i += 1;
    if (i >= text.length) break;
    const ch = text[i] ?? '';
    if (ch === '"') {
      let j = i + 1;
      let value = '';
      while (j < text.length && text[j] !== '"') {
        value += text[j];
        j += 1;
      }
      tokens.push(value);
      i = j + 1;
    } else if (ch === '{') {
      let depth = 0;
      let j = i;
      while (j < text.length) {
        if (text[j] === '{') depth += 1;
        if (text[j] === '}') depth -= 1;
        j += 1;
        if (depth === 0) break;
      }
      tokens.push(text.slice(i, j));
      i = j;
    } else {
      let j = i;
      while (j < text.length && !/\s/.test(text[j] ?? '')) j += 1;
      tokens.push(text.slice(i, j));
      i = j;
    }
  }
  return tokens;
}
