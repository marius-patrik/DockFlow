import type { Parser, Quantity } from './evaluate-cad-expression';
import { dimensionName } from './evaluate-cad-expression-dimension-name';
import { plain } from './evaluate-cad-expression-plain';

/** Unitless operands adopt the other side's dimension (bare numbers in
 * dimension fields are millimetres); two different real dimensions clash. */
export function requireCompatible(parser: Parser, a: Quantity, b: Quantity, op: string): Quantity {
  if (parser.dead > 0) return plain(0);
  const aPlain = a.length === 0 && a.angle === 0;
  const bPlain = b.length === 0 && b.angle === 0;
  if (aPlain) return b;
  if (bPlain) return a;
  if (a.length !== b.length || a.angle !== b.angle) {
    throw new Error(
      `expression "${parser.text}": unit mismatch for ${op}: ${dimensionName(a)} vs ${dimensionName(b)}`,
    );
  }
  return a;
}
