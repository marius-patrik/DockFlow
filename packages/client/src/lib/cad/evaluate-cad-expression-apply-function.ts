import type { Parser, Quantity } from './evaluate-cad-expression';
import { dimensionName } from './evaluate-cad-expression-dimension-name';
import { plain } from './evaluate-cad-expression-plain';
import { requireCompatible } from './evaluate-cad-expression-require-compatible';

export function applyFunction(
  parser: Parser,
  name: string,
  fn: (...args: number[]) => number,
  args: Quantity[],
): Quantity {
  if (name === 'sin' || name === 'cos' || name === 'tan') {
    if (args[0]?.length !== 0) {
      throw new Error(
        `expression "${parser.text}": ${name} expects an angle, got ${dimensionName(args[0]!)}`,
      );
    }
    return plain(fn(args[0]!.value));
  }
  if (name === 'sqrt') {
    return {
      value: fn(args[0]!.value),
      length: (args[0]?.length ?? 0) / 2,
      angle: (args[0]?.angle ?? 0) / 2,
    };
  }
  if (name === 'min' || name === 'max') {
    const dimension = args.reduce((acc, arg) => requireCompatible(parser, acc, arg, name));
    return { ...dimension, value: fn(...args.map((arg) => arg.value)) };
  }
  return { ...args[0]!, value: fn(...args.map((arg) => arg.value)) };
}
