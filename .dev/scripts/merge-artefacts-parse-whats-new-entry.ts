import { type AddFinding, type Token, WHATS_NEW_KEYS } from './merge-artefacts';
import { consumeWhatsNewValue } from './merge-artefacts-consume-whats-new-value';

/** Parse one `{ ... }` entry starting at tokens[start] === '{'. */
export function parseWhatsNewEntry(
  tokens: Token[],
  start: number,
  entryIndex: number,
  add: AddFinding,
): { next: number; entryLine: number; seen: Map<string, Token> } {
  const entryLine = tokens[start]!.line;
  const seen = new Map<string, Token>();
  let i = start + 1;
  while (i < tokens.length && tokens[i]!.value !== '}') {
    const token = tokens[i]!;
    if (token.value === ',') {
      i++;
      continue;
    }
    if (token.kind === 'string') {
      add(
        'whats-new-fused-entry',
        token.line,
        `entry ${entryIndex}: orphan string where a key belongs (fused entries?): ${JSON.stringify(token.value.slice(0, 60))}`,
      );
      i++;
      continue;
    }
    if (token.kind !== 'ident') {
      add('whats-new-fused-entry', token.line, `entry ${entryIndex}: unexpected ${token.value}`);
      i++;
      continue;
    }
    const key = token;
    i++;
    if (!WHATS_NEW_KEYS.has(key.value))
      add('whats-new-unknown-key', key.line, `entry ${entryIndex}: unknown key '${key.value}'`);
    if (seen.has(key.value))
      add(
        'whats-new-fused-entry',
        key.line,
        `entry ${entryIndex}: duplicate '${key.value}' (fused entries? first at line ${seen.get(key.value)?.line})`,
      );
    if (tokens[i]?.value !== ':') {
      add('whats-new-fused-entry', key.line, `entry ${entryIndex}: '${key.value}' has no value`);
      continue;
    }
    i = consumeWhatsNewValue(tokens, i + 1, key, entryIndex, seen, add);
  }
  return { next: i + 1, entryLine, seen }; // past '}' (or EOF)
}
