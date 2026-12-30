import type { MergeArtefactFinding } from './merge-artefacts';

function lineAt(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) if (text[i] === '\n') line++;
  return line;
}

// a later syntax error are still reported.
export function checkJsonText(filePath: string, text: string): MergeArtefactFinding[] {
  const findings: MergeArtefactFinding[] = [];
  let pos = 0;
  const fail = (detail: string, at = pos): never => {
    findings.push({ rule: 'invalid-json', path: filePath, line: lineAt(text, at), detail });
    throw new Error('invalid-json');
  };
  const skipWs = () => {
    while (pos < text.length && ' \t\n\r'.includes(text[pos]!)) pos++;
  };
  const parseString = (): string => {
    const start = pos;
    pos++; // opening quote
    let out = '';
    while (pos < text.length) {
      const ch = text[pos++]!;
      if (ch === '"') return out;
      if (ch === '\\') {
        const esc = text[pos++];
        if (esc === 'u') {
          const hex = text.slice(pos, pos + 4);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail('bad \\u escape in string', start);
          out += String.fromCharCode(Number.parseInt(hex, 16));
          pos += 4;
        } else if ('"\\/bfnrt'.includes(esc ?? '')) {
          out +=
            { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' }[
              esc as string
            ] ?? '';
        } else fail(`bad escape \\${esc ?? ''} in string`, start);
      } else if (ch < ' ') fail('control character in string', start);
      else out += ch;
    }
    return fail('unterminated string', start);
  };
  const parseObject = (jsonPath: string, depth: number): void => {
    pos++; // '{'
    const seen = new Set<string>();
    skipWs();
    if (text[pos] === '}') {
      pos++;
      return;
    }
    for (;;) {
      skipWs();
      if (text[pos] !== '"') fail(`expected object key at ${jsonPath}`);
      const keyAt = pos;
      const key = parseString();
      if (seen.has(key)) {
        findings.push({
          rule: 'duplicate-json-key',
          path: filePath,
          line: lineAt(text, keyAt),
          detail: `duplicate key ${JSON.stringify(key)} at ${jsonPath} (later value silently wins)`,
        });
      }
      seen.add(key);
      skipWs();
      if (text[pos] !== ':') fail(`expected ':' after key ${JSON.stringify(key)}`);
      pos++;
      parseValue(`${jsonPath}.${key}`, depth + 1);
      skipWs();
      if (text[pos] === ',') pos++;
      else if (text[pos] === '}') {
        pos++;
        return;
      } else fail(`expected ',' or '}' at ${jsonPath}`);
    }
  };
  const parseArray = (jsonPath: string, depth: number): void => {
    pos++; // '['
    skipWs();
    if (text[pos] === ']') {
      pos++;
      return;
    }
    for (let index = 0; ; index++) {
      parseValue(`${jsonPath}[${index}]`, depth + 1);
      skipWs();
      if (text[pos] === ',') pos++;
      else if (text[pos] === ']') {
        pos++;
        return;
      } else fail(`expected ',' or ']' at ${jsonPath}`);
    }
  };
  const parseLiteral = (jsonPath: string): void => {
    if (text[pos] === '"') parseString();
    else if (text.startsWith('true', pos)) pos += 4;
    else if (text.startsWith('false', pos)) pos += 5;
    else if (text.startsWith('null', pos)) pos += 4;
    else {
      const number = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(pos));
      if (!number) fail(`unexpected token at ${jsonPath}`);
      pos += (number as RegExpExecArray)[0].length;
    }
  };
  const parseValue = (jsonPath: string, depth: number): void => {
    if (depth > 200) fail('nesting deeper than 200 levels');
    skipWs();
    if (text[pos] === '{') parseObject(jsonPath, depth);
    else if (text[pos] === '[') parseArray(jsonPath, depth);
    else parseLiteral(jsonPath);
  };
  try {
    parseValue('$', 0);
    skipWs();
    if (pos < text.length) fail('trailing content after top-level value');
  } catch (error) {
    if (!(error instanceof Error) || error.message !== 'invalid-json') throw error;
  }
  return findings;
}
