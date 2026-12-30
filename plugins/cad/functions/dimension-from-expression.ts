import { cadExpressionDependencies } from './cad-expression-dependencies';
import { evaluateCadExpression } from './evaluate-cad-expression';

/**
 * Dimension value from an expression / parameter reference
 * (`width / 2`, `25mm`, `1in`, `if(wall > 2, 10, 5)`). Throws the
 * evaluator's named error on unknown names / unit mismatch.
 */
export function dimensionFromExpression(
  text: string,
  parameters: Record<string, number> = {},
): { value: number; dependencies: string[]; expression: string } {
  const values = new Map(Object.entries(parameters));
  return {
    value: evaluateCadExpression(text, values),
    dependencies: cadExpressionDependencies(text),
    expression: text,
  };
}
