import {
  CONDITION_FUNCTIONS,
  CONDITION_PROPERTIES,
  type ConditionNode,
  NUMERIC_PROPERTIES,
} from './custom-rules-types';
import { parseRuleLength } from './parse-rule-length';

export function compileCondition(text: string): {
  ast: ConditionNode | null;
  errors: string[];
} {
  const errors: string[] = [];
  const tokens: string[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i] as string;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "'" || ch === '"') {
      const end = text.indexOf(ch, i + 1);
      if (end === -1) {
        errors.push(`Unclosed string in condition "${text}"`);
        break;
      }
      tokens.push(`'${text.slice(i + 1, end)}'`);
      i = end + 1;
      continue;
    }
    const two = text.slice(i, i + 2);
    if (['&&', '||', '==', '!=', '<=', '>='].includes(two)) {
      tokens.push(two);
      i += 2;
      continue;
    }
    if ('()<>!,.'.includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    const word = /^[A-Za-z_][A-Za-z0-9_]*/.exec(text.slice(i));
    if (word) {
      tokens.push(word[0]);
      i += word[0].length;
      continue;
    }
    const number = /^-?\d+(?:\.\d+)?(?:mm|mil|in|um)?/.exec(text.slice(i));
    if (number) {
      tokens.push(number[0]);
      i += number[0].length;
      continue;
    }
    errors.push(`Unexpected character "${ch}" in condition`);
    i++;
  }
  let pos = 0;
  const take = (expected?: string): string | undefined => {
    const token = tokens[pos];
    if (expected !== undefined && token !== expected) return undefined;
    pos++;
    return token;
  };
  const parsePrimary = (): ConditionNode | null => {
    if (take('(')) {
      const inner = parseOr();
      if (!take(')')) errors.push('Missing ) in condition');
      return inner;
    }
    if (take('!')) {
      const inner = parsePrimary();
      return inner ? { kind: 'not', inner } : null;
    }
    const side = take();
    if (side !== 'A' && side !== 'B') {
      errors.push(`Condition must start with A. or B. (got "${side ?? 'end'}")`);
      return null;
    }
    if (!take('.')) {
      errors.push(`Expected . after ${side} in condition`);
      return null;
    }
    const member = take();
    if (!member) {
      errors.push(`Expected property or function after ${side}.`);
      return null;
    }
    if (take('(')) {
      const argToken = take();
      if (!take(')')) errors.push(`Missing ) after ${side}.${member}(…)`);
      if (!(CONDITION_FUNCTIONS as readonly string[]).includes(member))
        errors.push(
          `Unknown condition function ${side}.${member} (known: ${CONDITION_FUNCTIONS.join(', ')})`,
        );
      const arg =
        argToken?.startsWith("'") && argToken.endsWith("'")
          ? argToken.slice(1, -1)
          : (argToken ?? '');
      return { kind: 'call', side, fn: member, arg };
    }
    if (!(CONDITION_PROPERTIES as readonly string[]).includes(member))
      errors.push(
        `Unknown condition property ${side}.${member} (known: ${CONDITION_PROPERTIES.join(', ')})`,
      );
    const op = take();
    if (!op || !['==', '!=', '<', '<=', '>', '>='].includes(op)) {
      errors.push(`Expected comparison after ${side}.${member} (got "${op ?? 'end'}")`);
      return null;
    }
    const literalToken = take();
    if (literalToken === undefined) {
      errors.push(`Missing value after ${side}.${member} ${op}`);
      return null;
    }
    let literal: string | number;
    if (literalToken.startsWith("'")) literal = literalToken.slice(1, -1);
    else {
      const parsed = parseRuleLength(literalToken);
      if (parsed === null) {
        errors.push(`Bad condition value "${literalToken}"`);
        return null;
      }
      literal = parsed;
    }
    if (NUMERIC_PROPERTIES.has(member) && typeof literal !== 'number')
      errors.push(`${side}.${member} compares against a number (e.g. 0.5mm)`);
    if (!NUMERIC_PROPERTIES.has(member) && typeof literal !== 'string')
      errors.push(`${side}.${member} compares against a quoted string`);
    return { kind: 'compare', side, property: member, op, literal };
  };
  const parseAnd = (): ConditionNode | null => {
    let left = parsePrimary();
    while (left && take('&&')) {
      const right = parsePrimary();
      if (!right) return left;
      left = { kind: 'and', left, right };
    }
    return left;
  };
  const parseOr = (): ConditionNode | null => {
    let left = parseAnd();
    while (left && take('||')) {
      const right = parseAnd();
      if (!right) return left;
      left = { kind: 'or', left, right };
    }
    return left;
  };
  const ast = text.trim() ? parseOr() : null;
  if (!text.trim()) errors.push('Empty condition');
  if (pos < tokens.length) errors.push(`Trailing "${tokens[pos]}" in condition`);
  return { ast: errors.length === 0 ? ast : null, errors };
}
