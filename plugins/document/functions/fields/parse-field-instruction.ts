import type { ParsedField } from './field-types';
import { tokenize } from './tokenize';

export function parseFieldInstruction(instruction: string): ParsedField {
  const raw = instruction.trim().replace(/^\{+/, '').replace(/\}+$/, '').trim();
  if (raw.startsWith('=')) {
    const tokens = tokenize(raw.slice(1));
    const switches: Record<string, string | true> = {};
    const args: string[] = [];
    for (let i = 0; i < tokens.length; i += 1) {
      const token = tokens[i] ?? '';
      if (token.startsWith('\\')) {
        switches[token.slice(1).toLowerCase()] = tokens[i + 1] ?? true;
        i += 1;
      } else args.push(token);
    }
    return { name: 'FORMULA', args: [args.join(' ')], switches, raw };
  }
  const tokens = tokenize(raw);
  const name = (tokens[0] ?? '').toUpperCase();
  const args: string[] = [];
  const switches: Record<string, string | true> = {};
  for (let i = 1; i < tokens.length; i += 1) {
    const token = tokens[i] ?? '';
    if (token.startsWith('\\') && token.length >= 2 && !/^\\\d/.test(token)) {
      const key = token.slice(1).toLowerCase();
      const next = tokens[i + 1];
      if (next !== undefined && !next.startsWith('\\')) {
        switches[key] = next;
        i += 1;
      } else switches[key] = true;
    } else args.push(token);
  }
  return { name, args, switches, raw };
}
