import { KEYWORDS } from './script-runtime';
import type { HighlightToken } from './scripting-catalogue';

export function highlightScript(source: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  const pattern =
    /(#[^\n]*)|(f?"(?:[^"\\]|\\.)*"|f?'(?:[^'\\]|\\.)*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)|(\s+|.)/g;
  for (let match = pattern.exec(source); match; match = pattern.exec(source)) {
    const [, comment, string, number, name] = match;
    tokens.push({
      text: match[0],
      kind: comment
        ? 'comment'
        : string
          ? 'string'
          : number
            ? 'number'
            : name
              ? KEYWORDS.has(name)
                ? 'keyword'
                : 'name'
              : 'plain',
    });
  }
  return tokens;
}
