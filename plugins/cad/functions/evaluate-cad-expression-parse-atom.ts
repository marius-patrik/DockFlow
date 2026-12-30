import { FUNCTIONS, type Parser, type Quantity, UNIT_SUFFIXES } from './evaluate-cad-expression';
import { applyFunction } from './evaluate-cad-expression-apply-function';
import { parseComparison } from './evaluate-cad-expression-parse-comparison';
import { parseConditional } from './evaluate-cad-expression-parse-conditional';
import { peek } from './evaluate-cad-expression-peek';
import { plain } from './evaluate-cad-expression-plain';
import { skipSpace } from './evaluate-cad-expression-skip-space';

export function parseAtom(parser: Parser): Quantity {
  skipSpace(parser);
  const char = peek(parser);
  if (char === '(') {
    parser.pos++;
    const value = parseComparison(parser);
    skipSpace(parser);
    if (peek(parser) !== ')') throw new Error(`expression "${parser.text}": missing )`);
    parser.pos++;
    return value;
  }
  const number = /^[0-9]*\.?[0-9]+([eE][+-]?.[0-9]+)?/.exec(parser.text.slice(parser.pos));
  if (number) {
    parser.pos += number[0].length;
    const unit = /^(mm|cm|in|deg|m)(?![A-Za-z0-9_])/.exec(parser.text.slice(parser.pos));
    if (unit) {
      parser.pos += unit[0].length;
      const suffix = UNIT_SUFFIXES[unit[0] as keyof typeof UNIT_SUFFIXES];
      return { ...suffix, value: Number(number[0]) * suffix.value };
    }
    return plain(Number(number[0]));
  }
  const name = /^[A-Za-z_][A-Za-z0-9_]*/.exec(parser.text.slice(parser.pos));
  if (name) {
    parser.pos += name[0].length;
    skipSpace(parser);
    if (peek(parser) === '(') {
      parser.pos++;
      if (name[0] === 'if') return parseConditional(parser);
      const fn = FUNCTIONS[name[0]];
      if (!fn && parser.dead === 0) {
        throw new Error(`expression "${parser.text}": unknown function ${name[0]}`);
      }
      const args = [parseComparison(parser)];
      skipSpace(parser);
      while (peek(parser) === ',') {
        parser.pos++;
        args.push(parseComparison(parser));
        skipSpace(parser);
      }
      if (peek(parser) !== ')') throw new Error(`expression "${parser.text}": missing )`);
      parser.pos++;
      if (parser.dead > 0 || !fn) return plain(0);
      return applyFunction(parser, name[0], fn, args);
    }
    if (name[0] === 'pi') return plain(Math.PI);
    const value = parser.values.get(name[0]);
    if (value === undefined) {
      if (parser.dead > 0) return plain(0);
      throw new Error(`expression "${parser.text}": unknown parameter ${name[0]}`);
    }
    return plain(value);
  }
  throw new Error(`expression "${parser.text}": unexpected "${char || 'end of input'}"`);
}
