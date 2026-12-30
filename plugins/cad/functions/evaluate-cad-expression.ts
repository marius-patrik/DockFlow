import { parseComparison } from './evaluate-cad-expression-parse-comparison';
import { skipSpace } from './evaluate-cad-expression-skip-space';

export interface Quantity {
  value: number;
  /** Length exponent: 1 = mm, 2 = mm², 0 = unitless. */
  length: number;
  /** Angle exponent: 1 = degrees. */
  angle: number;
}

export const UNIT_SUFFIXES: Record<'mm' | 'cm' | 'm' | 'in' | 'deg', Quantity> = {
  mm: { value: 1, length: 1, angle: 0 },
  cm: { value: 10, length: 1, angle: 0 },
  m: { value: 1000, length: 1, angle: 0 },
  in: { value: 25.4, length: 1, angle: 0 },
  deg: { value: 1, length: 0, angle: 1 },
};

export const FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sin: (deg) => Math.sin((deg * Math.PI) / 180),
  cos: (deg) => Math.cos((deg * Math.PI) / 180),
  tan: (deg) => Math.tan((deg * Math.PI) / 180),
  sqrt: Math.sqrt,
  abs: Math.abs,
  min: Math.min,
  max: Math.max,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
};

export interface Parser {
  text: string;
  pos: number;
  values: ReadonlyMap<string, number>;
  /** >0 while parsing the untaken branch of `if(...)`: syntax is
   * consumed, values and name/unit errors are suppressed. */
  dead: number;
}

/** Evaluate one parameter expression against resolved parameter values. */
export function evaluateCadExpression(text: string, values: ReadonlyMap<string, number>): number {
  const parser: Parser = { text, pos: 0, values, dead: 0 };
  const value = parseComparison(parser);
  skipSpace(parser);
  if (parser.pos !== text.length) {
    throw new Error(`expression "${text}": trailing "${text.slice(parser.pos)}"`);
  }
  if (!Number.isFinite(value.value)) throw new Error(`expression "${text}": result is not finite`);
  return value.value;
}
export { cadExpressionDependencies } from './cad-expression-dependencies';
