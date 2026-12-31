import type { LengthExpression } from './types';

/** Serialise a length expression back to its CSS value. */
export function serializeLengthExpression(expression: LengthExpression): string {
  switch (expression.kind) {
    case 'number-unit':
      return `${expression.amount}${expression.unit}`;
    case 'var':
      return expression.fallback
        ? `var(${expression.name}, ${expression.fallback})`
        : `var(${expression.name})`;
    case 'calc-var-multiplier':
      return `calc(var(${expression.name}) * ${expression.multiplier})`;
    case 'keyword':
      return expression.keyword;
    case 'raw':
      return expression.raw;
  }
}
